"use client";

import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { AppCard, AppButton, EmptyState, StatusBadge } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { apiGet, apiPost } from "@/lib/api";

function formatAUD(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    cents / 100,
  );
}

type Listing = {
  id: string;
  title: string;
  description: string;
  budgetCents: number;
  suburb: string;
  status: string;
};

export function MarketplacePage() {
  const [suburb, setSuburb] = useState("Brisbane");

  const { data, refetch, isFetching } = useQuery({
    queryKey: ["marketplace", suburb],
    queryFn: () =>
      apiGet<{ listings: Listing[] }>(`/marketplace/listings?suburb=${encodeURIComponent(suburb)}`),
    enabled: !!suburb,
  });

  const book = useMutation({
    mutationFn: (listingId: string) =>
      apiPost(`/marketplace/listings/${listingId}/book`, {
        customerName: "Web Customer",
        customerPhone: "+61400000001",
      }),
  });

  const listings = data?.listings ?? [];

  return (
    <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-3xl mx-auto">
      <div className="card p-8">
        <h1 className="text-headline text-ink">TradieMate Marketplace</h1>
        <p className="text-body text-ink-muted mt-2">
          Book verified local tradies with escrow-protected payments.
        </p>

        <div className="mt-8">
          <label className="fl" htmlFor="suburb-search">
            Suburb
          </label>
          <div className="flex gap-3 items-stretch">
            <div className="flex-1">
              <input
                id="suburb-search"
                className="input"
                value={suburb}
                onChange={(e) => setSuburb(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") refetch();
                }}
                placeholder="e.g. Brisbane"
              />
            </div>
            <AppButton onClick={() => refetch()} disabled={isFetching || !suburb}>
              <Icon name="scan" size={16} />
              Search
            </AppButton>
          </div>
          <p className="fh">
            Payment is held in escrow and only released when the job is done.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mt-10 mb-4">
        <h2 className="sec-title">
          {suburb ? `Jobs near ${suburb}` : "Available jobs"}
        </h2>
        {listings.length > 0 && (
          <StatusBadge label={`${listings.length} listing${listings.length > 1 ? "s" : ""}`} />
        )}
      </div>

      {listings.length === 0 ? (
        <EmptyState
          title="No listings found"
          description="Try another suburb or check back later."
        />
      ) : (
        <div className="space-y-4">
          {listings.map((listing) => (
            <AppCard key={listing.id} className="p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-card text-ink">{listing.title}</h3>
                    <StatusBadge label={listing.status} />
                  </div>
                  <p className="text-body text-ink-muted mt-2">{listing.description}</p>
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 mt-3">
                    <span className="text-caption text-stone flex items-center gap-2">
                      <Icon name="marker" size={14} />
                      {listing.suburb}
                    </span>
                    <span className="lia text-cta">{formatAUD(listing.budgetCents)}</span>
                  </div>
                </div>
                <AppButton
                  size="sm"
                  onClick={() => book.mutate(listing.id)}
                  disabled={book.isPending}
                >
                  {book.isPending ? "Booking…" : "Book with escrow"}
                </AppButton>
              </div>
            </AppCard>
          ))}
        </div>
      )}
    </div>
  );
}
