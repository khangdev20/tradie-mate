"use client";

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AppCard, AppButton, EmptyState, StatusBadge } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { apiPost } from "@/lib/api";

type DispatchJob = {
  id: string;
  title: string;
  status: string;
  propertyAddress: string;
  scheduledAt: string;
};

function statusVariant(status: string): "success" | "warning" | "info" | "neutral" {
  const s = status.toUpperCase();
  if (s === "DISPATCHED" || s === "ASSIGNED" || s === "EN_ROUTE") return "success";
  if (s === "QUEUED" || s === "PENDING") return "warning";
  if (s === "SCHEDULED" || s === "ACTIVE") return "info";
  return "neutral";
}

export function EnterprisePortalPage() {
  const [apiKey, setApiKey] = useState("");
  const [orgId, setOrgId] = useState("");

  const { data, refetch, isFetching } = useQuery({
    queryKey: ["enterprise-jobs", orgId, apiKey],
    queryFn: async () => {
      const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000";
      const res = await fetch(`${apiBase}/enterprise/organizations/${orgId}/jobs`, {
        headers: { "x-enterprise-api-key": apiKey },
      });
      if (!res.ok) throw new Error("Failed to load jobs");
      const json = await res.json();
      return json.data as { jobs: DispatchJob[] };
    },
    enabled: false,
  });

  const dispatch = useMutation({
    mutationFn: (jobId: string) =>
      apiPost(`/enterprise/jobs/${jobId}/dispatch`, { tradieId: "auto" }),
  });

  const jobs = data?.jobs ?? [];

  return (
    <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-3xl mx-auto">
      <div className="card p-8">
        <h1 className="text-headline text-ink">Enterprise Property Portal</h1>
        <p className="text-body text-ink-muted mt-2">
          Dispatch verified tradies to property maintenance jobs.
        </p>

        <div className="mt-8 space-y-5">
          <div>
            <label className="fl" htmlFor="org-id">
              Organization ID
            </label>
            <input
              id="org-id"
              className="input"
              placeholder="org_..."
              value={orgId}
              onChange={(e) => setOrgId(e.target.value)}
            />
          </div>
          <div>
            <label className="fl" htmlFor="enterprise-key">
              Enterprise API key
            </label>
            <input
              id="enterprise-key"
              className="input"
              type="password"
              placeholder="••••••••••••"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <p className="fh">Your key is sent straight to the API — never stored.</p>
          </div>
          <AppButton onClick={() => refetch()} disabled={!orgId || !apiKey || isFetching} block>
            Load job queue
          </AppButton>
        </div>
      </div>

      <div className="flex items-center justify-between mt-10 mb-4">
        <h2 className="sec-title">Dispatch queue</h2>
        {jobs.length > 0 && <StatusBadge label={`${jobs.length} job${jobs.length > 1 ? "s" : ""}`} />}
      </div>

      {jobs.length === 0 ? (
        <EmptyState
          title="No jobs loaded"
          description="Enter your organization ID and API key to view the dispatch queue."
        />
      ) : (
        <div className="space-y-4">
          {jobs.map((job) => (
            <AppCard key={job.id} className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-card text-ink">{job.title}</h3>
                    <StatusBadge label={job.status} variant={statusVariant(job.status)} />
                  </div>
                  <p className="text-body text-ink-muted mt-2 flex items-center gap-2">
                    <Icon name="marker" size={13} />
                    {job.propertyAddress}
                  </p>
                  <p className="text-caption text-stone mt-1">
                    Scheduled {new Date(job.scheduledAt).toLocaleString("en-AU")}
                  </p>
                </div>
                <AppButton
                  size="sm"
                  onClick={() => dispatch.mutate(job.id)}
                  disabled={dispatch.isPending}
                >
                  Dispatch
                </AppButton>
              </div>
            </AppCard>
          ))}
        </div>
      )}
    </div>
  );
}
