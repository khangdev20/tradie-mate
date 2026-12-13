"use client";

// Tradie sign-up wizard wired to Core (ADR-0056). Design: design/Join.dc.html. Built from components/ds.
// Every call goes straight to Core with the session cookie; the paths are on Core's credentialed CORS list.
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from "react";
import {
  Button,
  ButtonLink,
  Checkbox,
  ChipGroup,
  Icon,
  ListGroup,
  Notice,
  PhoneInput,
  ProgressSteps,
  TextInput,
  UploadRow,
  type StatusTone,
} from "@/components/ds";
import { LEGAL_DOCS, LEGAL_VERSIONS } from "@/legal/constants";
import { australianMobile, CoreError, coreFetch, nationalMobile } from "@/lib/core-client";

type TradeType = "PLUMBER" | "ELECTRICIAN" | "CARPENTER" | "HVAC" | "PAINTER" | "TILER" | "ROOFER" | "OTHER";
type DocType = "TRADE_LICENCE" | "PUBLIC_LIABILITY_INSURANCE" | "WHITE_CARD";
type Step = 0 | 1 | 2 | 3;
type FieldKey =
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "code"
  | "trade"
  | "businessName"
  | "abn"
  | "liability"
  | "consent";
type FieldErrors = Partial<Record<FieldKey, string>>;

interface OnboardingStatus {
  onboarding_status: string;
  resume_step: string;
  tradie: { first_name?: string; last_name?: string; trade_type?: string; business_name?: string } | null;
  documents: Array<{ doc_type: string; status: string }>;
  can_access_app: boolean;
}

type AbnCheck =
  | { abn: string; kind: "valid"; entityName: string | null }
  | { abn: string; kind: "invalid" | "inactive" | "unavailable" };

interface DocState {
  state: "idle" | "uploading" | "uploaded" | "failed" | "onfile";
  fileName?: string;
  /** Server review status for documents already on file */
  review?: string;
}

const STEP_LABELS = ["Create your account", "Your business", "Licences and insurance", "Get paid"];

// "Gas fitter" from the prototype is not an API trade; heating, cooling and gas work maps to HVAC.
const TRADES: Array<{ value: TradeType; label: string }> = [
  { value: "PLUMBER", label: "Plumber" },
  { value: "ELECTRICIAN", label: "Electrician" },
  { value: "CARPENTER", label: "Carpenter" },
  { value: "HVAC", label: "Air con, heating and gas" },
  { value: "PAINTER", label: "Painter" },
  { value: "TILER", label: "Tiler" },
  { value: "ROOFER", label: "Roofer" },
  { value: "OTHER", label: "Other" },
];

const DOC_ROWS: Array<{ type: DocType; title: string; hint: string }> = [
  { type: "TRADE_LICENCE", title: "Trade licence", hint: "QBCC or state equivalent" },
  { type: "PUBLIC_LIABILITY_INSURANCE", title: "Public liability insurance", hint: "Certificate of currency" },
  { type: "WHITE_CARD", title: "White Card", hint: "Construction induction card" },
];

const DOC_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const DOC_MIMES = DOC_ACCEPT.split(",");
const MAX_DOC_BYTES = 20 * 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 120_000;
/** Status values after business details were saved (OnboardingService.getStatus). */
const PROFILE_DONE = ["PROFILE_SUBMITTED", "DOCS_IN_PROGRESS", "DOCS_SUBMITTED", "MANUAL_REVIEW"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The PhoneInput shows +61, so also accept the 9-digit national form ("412 345 678"). */
function wizardMobile(value: string) {
  const compact = value.trim().replace(/[\s()-]/g, "");
  return australianMobile(/^4\d{8}$/.test(compact) ? `0${compact}` : value);
}

function friendly(failure: unknown, fallback: string) {
  return failure instanceof CoreError ? failure.message : fallback;
}

function docStatus(doc: DocState): { label: string; tone: StatusTone } | undefined {
  switch (doc.state) {
    case "uploading":
      return { label: "Uploading…", tone: "neutral" };
    case "uploaded":
      return { label: "Uploaded", tone: "positive" };
    case "failed":
      return { label: "Upload failed, try again", tone: "danger" };
    case "onfile":
      if (doc.review === "VERIFIED") return { label: "Checked", tone: "positive" };
      if (doc.review === "REJECTED" || doc.review === "EXPIRED") return { label: "Needs a new file", tone: "danger" };
      return { label: "Uploaded", tone: "positive" };
    default:
      return undefined;
  }
}

function ErrorSummary({ message, fields, summaryRef }: { message: string; fields: FieldErrors; summaryRef?: Ref<HTMLDivElement> }) {
  const items = Object.values(fields).filter(Boolean) as string[];
  if (!message && items.length === 0) return null;
  return (
    <div ref={summaryRef} tabIndex={-1} role="alert" className="flex items-start outline-none gap-2.5 rounded-xl bg-tm-danger-tint px-3.5 py-3 text-sm leading-5 text-tm-danger-text">
      <Icon name="alert" size={18} className="mt-px shrink-0" />
      <div>
        {message ? <p>{message}</p> : <p>Check these and try again:</p>}
        {!message && items.length > 0 ? (
          <ul className="mt-1 list-disc pl-5">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

export function JoinWizard({ coreAuthUrl, coreApiUrl, panelOrigin }: { coreAuthUrl: string; coreApiUrl: string; panelOrigin: string }) {
  const [phase, setPhase] = useState<"checking" | "wizard" | "done">("checking");
  const [alreadySetUp, setAlreadySetUp] = useState(false);
  const [step, setStep] = useState<Step>(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("Checking your account…");
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  // Step 1: account
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);

  // Step 2: business
  const [trade, setTrade] = useState<TradeType | null>(null);
  const [businessName, setBusinessName] = useState("");
  const [abn, setAbn] = useState("");
  const [abnCheck, setAbnCheck] = useState<AbnCheck | null>(null);
  const [liability, setLiability] = useState<"yes" | "no" | null>(null);
  const [consent, setConsent] = useState(false);
  const latestAbn = useRef("");

  // Step 3: documents
  const [docs, setDocs] = useState<Record<DocType, DocState>>({
    TRADE_LICENCE: { state: "idle" },
    PUBLIC_LIABILITY_INSURANCE: { state: "idle" },
    WHITE_CARD: { state: "idle" },
  });
  const fileInputs = useRef<Partial<Record<DocType, HTMLInputElement | null>>>({});

  const headingRef = useRef<HTMLHeadingElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const focusHeading = useRef(false);
  const focusInvalid = useRef(false);
  const focusSummary = useRef(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const clearMessages = useCallback(() => {
    setFormError("");
    setFieldErrors({});
  }, []);

  const goTo = useCallback(
    (next: Step | "done") => {
      clearMessages();
      focusHeading.current = true;
      if (next === "done") {
        setPhase("done");
      } else {
        setPhase("wizard");
        setStep(next);
      }
    },
    [clearMessages],
  );

  const showFieldErrors = useCallback((errors: FieldErrors) => {
    setFormError("");
    setFieldErrors(errors);
    focusInvalid.current = true;
  }, []);

  // Focus: step heading on step change, first invalid field after validation, code field after sending.
  useEffect(() => {
    if (focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [phase, step]);

  useEffect(() => {
    if (!focusInvalid.current) return;
    focusInvalid.current = false;
    const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (invalid?.getAttribute("role") === "radiogroup") {
      invalid.querySelector<HTMLElement>('[role="radio"][tabindex="0"]')?.focus();
    } else {
      invalid?.focus();
    }
  }, [fieldErrors]);

  // The submit button is disabled while busy, so a form-level error would otherwise leave focus on <body>.
  useEffect(() => {
    if (!focusSummary.current || busy || !formError) return;
    focusSummary.current = false;
    summaryRef.current?.focus();
  }, [formError, busy]);

  useEffect(() => {
    if (sentTo && !busy) codeField.current?.focus();
  }, [sentTo, busy]);

  const loadStatus = useCallback(async () => {
    try {
      const body = await coreFetch<{ data?: OnboardingStatus }>(`${coreApiUrl}/api/v1/onboarding/status`);
      return body?.data ?? null;
    } catch (failure) {
      if (failure instanceof CoreError && failure.status === 401) return null;
      throw failure;
    }
  }, [coreApiUrl]);

  /** Sends a signed-in user to the right place. Returns false when the profile is not started. */
  const resume = useCallback(
    (data: OnboardingStatus) => {
      if (data.can_access_app || data.onboarding_status === "APPROVED_FOR_BETA") {
        setAlreadySetUp(true);
        goTo("done");
        return true;
      }
      if (PROFILE_DONE.includes(data.onboarding_status)) {
        setDocs((current) => {
          const next = { ...current };
          for (const doc of data.documents) {
            const type = doc.doc_type as DocType;
            if (type in next && doc.status !== "MISSING") next[type] = { state: "onfile", review: doc.status };
          }
          return next;
        });
        goTo(2);
        return true;
      }
      return false;
    },
    [goTo],
  );

  // Resume an existing session on first load.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await loadStatus();
        if (cancelled) return;
        if (!data) {
          setPhase("wizard");
          return;
        }
        if (resume(data)) return;
        // Signed in but no business details yet: keep the verified mobile, ask for the rest.
        const session = await coreFetch<{ user?: { phoneNumber?: string | null; phoneNumberVerified?: boolean } } | null>(
          `${coreAuthUrl}/get-session`,
        ).catch(() => null);
        if (cancelled) return;
        const sessionPhone = session?.user?.phoneNumberVerified ? australianMobile(session.user.phoneNumber ?? "") : null;
        if (sessionPhone) setVerifiedPhone(sessionPhone);
        const name = data.tradie;
        if (name?.first_name && !name.first_name.startsWith("+")) setFirstName(name.first_name);
        if (name?.last_name) setLastName(name.last_name);
        setPhase("wizard");
      } catch {
        if (!cancelled) setPhase("wizard");
      } finally {
        if (!cancelled) setStatus("");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [coreAuthUrl, loadStatus, resume]);

  async function run(action: () => Promise<void>, fallback: string) {
    setBusy(true);
    clearMessages();
    setStatus("");
    try {
      await action();
    } catch (failure) {
      setFormError(friendly(failure, fallback));
      focusSummary.current = true;
    } finally {
      setBusy(false);
    }
  }

  /* ── Step 1: account ─────────────────────────────────────────────────── */

  function accountErrors() {
    const errors: FieldErrors = {};
    if (!firstName.trim()) errors.firstName = "Enter your first name.";
    else if (firstName.trim().length > 50) errors.firstName = "First name must be 50 characters or fewer.";
    if (!lastName.trim()) errors.lastName = "Enter your last name.";
    else if (lastName.trim().length > 50) errors.lastName = "Last name must be 50 characters or fewer.";
    if (!EMAIL.test(email.trim()) || email.trim().length > 255) errors.email = "Enter an email address, such as you@example.com.";
    return errors;
  }

  async function sendCode(number: string) {
    await run(async () => {
      setStatus("Sending code…");
      try {
        await coreFetch(`${coreAuthUrl}/phone-number/send-otp`, { method: "POST", json: { phoneNumber: number } });
      } catch (failure) {
        setStatus("");
        if (failure instanceof CoreError && failure.status === 400) {
          throw new CoreError("Couldn’t send a code. Check your number and try again.", 400);
        }
        throw failure;
      }
      setSentTo(number);
      setCode("");
      setStatus(`We sent a code to ${nationalMobile(number)}.`);
    }, "Couldn’t send a code. Try again.");
  }

  async function verifyCode(number: string) {
    await run(async () => {
      setStatus("Checking code…");
      try {
        await coreFetch(`${coreAuthUrl}/phone-number/verify`, { method: "POST", json: { phoneNumber: number, code } });
      } catch (failure) {
        setStatus("");
        if (failure instanceof CoreError && failure.status >= 400 && failure.status < 500 && failure.status !== 429) {
          setFieldErrors({ code: "That code didn’t work. Check it or send a new code." });
          focusInvalid.current = true;
          return;
        }
        throw failure;
      }
      setVerifiedPhone(number);
      setSentTo(null);
      setStatus("Mobile verified.");
      const data = await loadStatus().catch(() => null);
      if (!data || !resume(data)) goTo(1);
    }, "That code didn’t work. Try again.");
  }

  function submitAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = accountErrors();
    if (!verifiedPhone) {
      if (!sentTo) {
        const number = wizardMobile(phone);
        if (!number) errors.phone = "Enter an Australian mobile number, such as 0412 345 678.";
        if (Object.keys(errors).length) return showFieldErrors(errors);
        void sendCode(number!);
        return;
      }
      if (!/^\d{6}$/.test(code.trim())) errors.code = "Enter the 6-digit code from the text message.";
      if (Object.keys(errors).length) return showFieldErrors(errors);
      void verifyCode(sentTo);
      return;
    }
    if (Object.keys(errors).length) return showFieldErrors(errors);
    goTo(1);
  }

  /* ── Step 2: business ────────────────────────────────────────────────── */

  const abnDigits = abn.replace(/\s/g, "");

  async function checkAbn(digits: string): Promise<AbnCheck> {
    latestAbn.current = digits;
    let result: AbnCheck;
    try {
      const body = await coreFetch<{ data?: { valid?: boolean; active?: boolean; entity_name?: string | null } }>(
        `${coreApiUrl}/api/v1/onboarding/abn/validate`,
        { method: "POST", json: { abn: digits } },
      );
      const data = body?.data;
      result = !data?.valid
        ? { abn: digits, kind: "invalid" }
        : !data.active
          ? { abn: digits, kind: "inactive" }
          : { abn: digits, kind: "valid", entityName: data.entity_name ?? null };
    } catch (failure) {
      if (failure instanceof CoreError && failure.code === "ABR_UNAVAILABLE") result = { abn: digits, kind: "unavailable" };
      else throw failure;
    }
    if (latestAbn.current === digits) setAbnCheck(result);
    return result;
  }

  function abnError(check: AbnCheck | null) {
    if (check?.kind === "invalid") return "That ABN isn’t valid. Check the 11 digits.";
    if (check?.kind === "inactive") return "That ABN is cancelled at the Australian Business Register. Use an active ABN.";
    return undefined;
  }

  function onAbnBlur() {
    if (!/^\d{11}$/.test(abnDigits) || abnCheck?.abn === abnDigits) return;
    checkAbn(abnDigits)
      .then((result) => {
        const message = abnError(result);
        setFieldErrors((current) => ({ ...current, abn: message }));
      })
      .catch(() => {
        /* Checked again on Continue. */
      });
  }

  function submitBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors: FieldErrors = {};
    if (!trade) errors.trade = "Choose your trade.";
    const name = businessName.trim();
    if (name.length < 2 || name.length > 200) errors.businessName = "Enter your business name (2 to 200 characters).";
    if (!/^\d{11}$/.test(abnDigits)) errors.abn = "Enter your 11-digit ABN.";
    if (!liability) errors.liability = "Choose yes or no.";
    if (!consent) errors.consent = "Agree to the Terms and Privacy Policy to continue.";
    if (Object.keys(errors).length) return showFieldErrors(errors);
    if (!verifiedPhone) return goTo(0);

    void run(async () => {
      const previous = abnCheck?.abn === abnDigits ? abnCheck : null;
      let check = previous;
      if (!check) {
        setStatus("Checking your ABN…");
        check = await checkAbn(abnDigits);
      }
      const message = abnError(check);
      if (message) {
        setStatus("");
        return showFieldErrors({ abn: message });
      }
      // First time the register is down: show the amber notice and let them press Continue again.
      if (check.kind === "unavailable" && previous?.kind !== "unavailable") {
        setStatus("We couldn’t check your ABN right now. Press Continue and we’ll check it later.");
        return;
      }
      setStatus("Saving your business details…");
      try {
        await coreFetch(`${coreApiUrl}/api/v1/onboarding/profile`, {
          method: "POST",
          json: {
            first_name: firstName.trim(),
            last_name: lastName.trim(),
            email: email.trim(),
            phone: verifiedPhone,
            trade_type: trade,
            business_name: name,
            abn: abnDigits,
            has_public_liability: liability === "yes",
            legal_consent: {
              terms_version: LEGAL_VERSIONS.terms,
              privacy_version: LEGAL_VERSIONS.privacy,
              disclaimer_version: LEGAL_VERSIONS.disclaimer,
              accepted_at: new Date().toISOString(),
            },
          },
        });
      } catch (failure) {
        setStatus("");
        if (!(failure instanceof CoreError)) throw failure;
        if (failure.status === 401) {
          setVerifiedPhone(null);
          goTo(0);
          setFormError("Your session ended. Verify your mobile again to continue.");
          return;
        }
        if (failure.code === "ABN_INVALID") return showFieldErrors({ abn: abnError({ abn: abnDigits, kind: "invalid" }) });
        if (failure.code === "ABN_INACTIVE") return showFieldErrors({ abn: abnError({ abn: abnDigits, kind: "inactive" }) });
        if (failure.code?.endsWith("_VERSION_MISMATCH")) {
          throw new CoreError("Our terms have changed. Reload the page and try again.", failure.status);
        }
        if (failure.status === 400) throw new CoreError("Some details weren’t accepted. Check them and try again.", 400);
        throw failure;
      }
      setStatus("Business details saved.");
      goTo(2);
    }, "Couldn’t save your business details. Try again.");
  }

  /* ── Step 3: documents ───────────────────────────────────────────────── */

  const uploading = Object.values(docs).some((d) => d.state === "uploading");
  const anyUploaded = Object.values(docs).some((d) => d.state === "uploaded" || d.state === "onfile");

  async function upload(type: DocType, file: File) {
    const title = DOC_ROWS.find((row) => row.type === type)!.title;
    clearMessages();
    if (!DOC_MIMES.includes(file.type)) {
      setDocs((d) => ({ ...d, [type]: { state: "failed", fileName: file.name } }));
      setFormError(`${title}: use a JPEG, PNG, WEBP or PDF file.`);
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setDocs((d) => ({ ...d, [type]: { state: "failed", fileName: file.name } }));
      setFormError(`${title}: that file is over 20 MB. Choose a smaller file.`);
      return;
    }
    setDocs((d) => ({ ...d, [type]: { state: "uploading", fileName: file.name } }));
    setStatus(`Uploading ${title}…`);
    const form = new FormData();
    // Core reads fields that arrive before the file, so documentType must come first.
    form.append("documentType", type);
    form.append("file", file, file.name);
    try {
      await coreFetch(`${coreApiUrl}/api/v1/documents/upload`, { method: "POST", form, timeoutMs: UPLOAD_TIMEOUT_MS });
      setDocs((d) => ({ ...d, [type]: { state: "uploaded", fileName: file.name } }));
      setStatus(`${title} uploaded.`);
    } catch (failure) {
      setDocs((d) => ({ ...d, [type]: { state: "failed", fileName: file.name } }));
      setStatus("");
      const status = failure instanceof CoreError ? failure.status : 0;
      if (status === 401) setFormError("Your session ended. Reload the page and sign in again.");
      else if (status === 403) setFormError("Finish your business details before uploading documents.");
      else if (status === 413) setFormError(`${title}: that file is over 20 MB. Choose a smaller file.`);
      else if (status === 415) setFormError(`${title}: use a JPEG, PNG, WEBP or PDF file.`);
      else if (status === 0 || status === 429 || status >= 500) setFormError(`${title}: ${friendly(failure, "upload failed. Try again.")}`);
      else setFormError(`${title}: upload failed. Try again.`);
    }
  }

  /* ── Step 4: get paid ────────────────────────────────────────────────── */

  function submitPayments(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async () => {
      setStatus("Opening Stripe…");
      let body: { data?: { url?: unknown } } | null;
      try {
        body = await coreFetch(`${coreApiUrl}/api/v1/earnings/connect-onboarding`, { method: "POST", json: {} });
      } catch (failure) {
        setStatus("");
        if (failure instanceof CoreError && failure.status === 403) {
          throw new CoreError("Only the business owner can connect Stripe. Ask them to set it up, or choose Set up later.", 403);
        }
        if (failure instanceof CoreError && failure.status === 401) {
          throw new CoreError("Your session ended. Reload the page and sign in again.", 401);
        }
        if (failure instanceof CoreError && failure.status === 409) {
          throw new CoreError("Your business profile changed. Reload the page and try again.", 409);
        }
        throw failure;
      }
      let destination: URL | null = null;
      try {
        if (typeof body?.data?.url === "string") destination = new URL(body.data.url);
      } catch {
        /* Treated as unavailable below. */
      }
      const stripeHost = destination && (destination.hostname === "stripe.com" || destination.hostname.endsWith(".stripe.com"));
      if (!destination || destination.protocol !== "https:" || !stripeHost || destination.username || destination.password) {
        setStatus("");
        throw new CoreError("Couldn’t open Stripe. Try again, or choose Set up later.", 0);
      }
      window.location.assign(destination.href);
    }, "Couldn’t open Stripe. Try again, or choose Set up later.");
  }

  /* ── Render ──────────────────────────────────────────────────────────── */

  const statusRegion = (
    <p role="status" className="mt-4 text-sm leading-5 text-tm-muted empty:hidden">
      {status}
    </p>
  );

  if (phase === "checking") return statusRegion;

  if (phase === "done") {
    return (
      <div className="flex flex-col items-center text-center">
        <span aria-hidden className="inline-flex size-28 items-center justify-center rounded-full bg-tm-cta text-white">
          <Icon name="check" size={52} strokeWidth={2} />
        </span>
        <h2 ref={headingRef} tabIndex={-1} className="mt-7 text-[32px] font-semibold tracking-[-0.5px] outline-none">
          {alreadySetUp ? "You’re already set up" : "You’re in"}
        </h2>
        <p className="mt-2.5 text-tm-body text-tm-muted">
          {alreadySetUp ? "Your account is ready to use." : "Next: invite your first customers from your dashboard."}
        </p>
        <div className="mt-8 w-full">
          <ButtonLink href={panelOrigin} size="lg" fullWidth>
            Open your dashboard
          </ButtonLink>
          <ButtonLink href="/#app" size="lg" variant="secondary" fullWidth className="mt-2.5">
            Get the app
          </ButtonLink>
        </div>
        {statusRegion}
      </div>
    );
  }

  const heading = (
    <h2 ref={headingRef} tabIndex={-1} className="text-[24px] leading-8 font-semibold tracking-[-0.3px] outline-none">
      {STEP_LABELS[step]}
    </h2>
  );

  const backButton = (to: Step) => (
    <Button type="button" variant="text" fullWidth className="mt-2 min-h-11" disabled={busy || uploading} onClick={() => goTo(to)}>
      Back
    </Button>
  );

  let body: ReactNode;
  if (step === 0) {
    const primary = busy ? "Please wait…" : verifiedPhone ? "Continue" : sentTo ? "Verify and continue" : "Send code";
    body = (
      <form ref={formRef} noValidate onSubmit={submitAccount} aria-busy={busy} className="mt-5 flex flex-col gap-[18px]">
        <div className="grid gap-[18px] sm:grid-cols-2">
          <TextInput
            label="First name"
            name="given-name"
            autoComplete="given-name"
            required
            maxLength={50}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            error={fieldErrors.firstName}
          />
          <TextInput
            label="Last name"
            name="family-name"
            autoComplete="family-name"
            required
            maxLength={50}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            error={fieldErrors.lastName}
          />
        </div>
        <TextInput
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          required
          maxLength={255}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        {verifiedPhone ? (
          <Notice tone="positive" icon="checkCircle">
            Mobile verified: {nationalMobile(verifiedPhone)}
          </Notice>
        ) : sentTo ? (
          <TextInput
            ref={codeField}
            label="6-digit code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            placeholder="000000"
            className="text-base font-semibold tracking-[6px]"
            hint={`We sent a code to ${nationalMobile(sentTo)}.`}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            error={fieldErrors.code}
          />
        ) : (
          <PhoneInput
            label="Mobile"
            name="phone"
            required
            placeholder="412 345 678"
            hint="We’ll text you a code to check it’s you."
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            error={fieldErrors.phone}
          />
        )}
        <p className="text-[13px] leading-[19px] text-tm-muted">
          You stay an independent business. TradieMate doesn&apos;t employ you, assign jobs or guarantee work. We provide the
          tools.
        </p>
        <ErrorSummary summaryRef={summaryRef} message={formError} fields={fieldErrors} />
        <Button type="submit" size="lg" fullWidth loading={busy}>
          {primary}
        </Button>
        {sentTo && !verifiedPhone ? (
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
            <Button type="button" variant="text" className="min-h-11" disabled={busy} onClick={() => void sendCode(sentTo)}>
              Send a new code
            </Button>
            <Button
              type="button"
              variant="text"
              className="min-h-11"
              disabled={busy}
              onClick={() => {
                setSentTo(null);
                setCode("");
                setStatus("");
                clearMessages();
              }}
            >
              Change number
            </Button>
          </div>
        ) : null}
      </form>
    );
  } else if (step === 1) {
    const abnHint =
      abnCheck?.abn === abnDigits && abnCheck.kind === "valid" && abnCheck.entityName
        ? `Registered to ${abnCheck.entityName}`
        : "11 digits, from the Australian Business Register";
    body = (
      <form ref={formRef} noValidate onSubmit={submitBusiness} aria-busy={busy} className="mt-5 flex flex-col gap-[18px]">
        <ChipGroup label="Trade" options={TRADES} value={trade} onChange={setTrade} error={fieldErrors.trade} />
        <TextInput
          label="Business name"
          name="organization"
          autoComplete="organization"
          required
          minLength={2}
          maxLength={200}
          placeholder="Smith Plumbing Co"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          error={fieldErrors.businessName}
        />
        <TextInput
          label="ABN"
          name="abn"
          inputMode="numeric"
          autoComplete="off"
          required
          maxLength={14}
          placeholder="11 digits"
          hint={abnHint}
          value={abn}
          onChange={(e) => {
            setAbn(e.target.value.replace(/[^\d\s]/g, ""));
            setFieldErrors((current) => (current.abn ? { ...current, abn: undefined } : current));
          }}
          onBlur={onAbnBlur}
          error={fieldErrors.abn}
        />
        {abnCheck?.abn === abnDigits && abnCheck.kind === "unavailable" ? (
          <Notice tone="warning" icon="alert" title="We couldn’t check your ABN right now">
            The Australian Business Register isn&apos;t responding. Press Continue and we&apos;ll check it later.
          </Notice>
        ) : null}
        <ChipGroup
          label="Do you have public liability insurance?"
          options={[
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
          value={liability}
          onChange={setLiability}
          error={fieldErrors.liability}
        />
        <div>
          <Checkbox
            name="consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-invalid={fieldErrors.consent ? true : undefined}
            aria-describedby={fieldErrors.consent ? "join-consent-error" : undefined}
          >
            I agree to the TradieMate {LEGAL_DOCS.terms.title} (including the disclaimer) and {LEGAL_DOCS.privacy.title}.
          </Checkbox>
          {fieldErrors.consent ? (
            <p id="join-consent-error" className="mt-2 flex items-center gap-1.5 text-[14px] text-tm-danger-text">
              <Icon name="alert" size={16} />
              {fieldErrors.consent}
            </p>
          ) : null}
        </div>
        <ErrorSummary summaryRef={summaryRef} message={formError} fields={fieldErrors} />
        <div>
          <Button type="submit" size="lg" fullWidth loading={busy}>
            {busy ? "Please wait…" : "Continue"}
          </Button>
          {backButton(0)}
        </div>
      </form>
    );
  } else if (step === 2) {
    body = (
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!uploading) goTo(3);
        }}
        aria-busy={uploading}
        className="mt-5"
      >
        <ListGroup label="Documents to upload">
          {DOC_ROWS.map((row) => {
            const doc = docs[row.type];
            const actionText =
              doc.state === "failed" ? "Try again" : doc.state === "idle" ? "Upload" : "Replace";
            return (
              <UploadRow
                key={row.type}
                title={row.title}
                hint={row.hint}
                fileName={doc.fileName}
                status={docStatus(doc)}
                actionText={actionText}
                actionLabel={
                  doc.state === "failed" ? `Upload ${row.title} again` : `${actionText} ${row.title}`
                }
                disabled={uploading}
                onUpload={() => fileInputs.current[row.type]?.click()}
              />
            );
          })}
        </ListGroup>
        {DOC_ROWS.map((row) => (
          <input
            key={row.type}
            ref={(el) => {
              fileInputs.current[row.type] = el;
            }}
            type="file"
            accept={DOC_ACCEPT}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void upload(row.type, file);
            }}
          />
        ))}
        <p className="mt-4 text-[13px] text-tm-muted">
          JPEG, PNG, WEBP or PDF, up to 20 MB each. We check these within 1 to 2 business days. You can add them later in the app.
        </p>
        <div className="mt-4">
          <ErrorSummary summaryRef={summaryRef} message={formError} fields={fieldErrors} />
        </div>
        <Button type="submit" size="lg" fullWidth className="mt-3" disabled={uploading}>
          {anyUploaded ? "Continue" : "Skip for now"}
        </Button>
      </form>
    );
  } else {
    body = (
      <form ref={formRef} noValidate onSubmit={submitPayments} aria-busy={busy} className="mt-5 flex flex-col gap-[18px]">
        <p className="text-tm-body leading-6">
          Connect your bank so customer payments go straight to you. TradieMate never holds your money.
        </p>
        <Notice icon="lock">Payments are handled by Stripe. You&apos;ll finish setup on Stripe&apos;s website.</Notice>
        <ErrorSummary summaryRef={summaryRef} message={formError} fields={fieldErrors} />
        <div>
          <Button type="submit" size="lg" fullWidth icon="bank" loading={busy}>
            {busy ? "Please wait…" : "Connect bank with Stripe"}
          </Button>
          <Button type="button" size="lg" variant="secondary" fullWidth className="mt-2.5" disabled={busy} onClick={() => goTo("done")}>
            Set up later
          </Button>
          {backButton(2)}
        </div>
      </form>
    );
  }

  return (
    <div>
      <ProgressSteps steps={STEP_LABELS} current={step} />
      <div className="mt-7">
        {heading}
        {body}
      </div>
      {statusRegion}
      <p className="mt-6 text-center text-[13px] text-tm-muted">
        Already set up?{" "}
        <ButtonLink href="/sign-in" variant="text" className="min-h-11 text-[13px]">
          Sign in
        </ButtonLink>
      </p>
    </div>
  );
}
