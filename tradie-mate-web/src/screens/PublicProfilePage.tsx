"use client";

import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge, EmptyState } from "@tradiemate/ui";
import { Icon } from "@/components/icons";
import { apiGet } from "@/lib/api";

function formatAUD(cents: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(
    cents / 100,
  );
}

type Profile = {
  firstName: string;
  lastName: string;
  tradeType: string;
  bio: string | null;
  avgRating: number;
  totalReviews: number;
  licenceVerified: boolean;
  insuranceVerified: boolean;
  hourlyRateCents: number | null;
  hourlyRatePublic: boolean;
  reviews: { rating: number; comment: string; createdAt: string }[];
};

export function PublicProfilePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const { data, isLoading, error } = useQuery({
    queryKey: ["profile", slug],
    queryFn: () => apiGet<Profile>(`/public/profiles/${slug}`),
    enabled: !!slug,
  });

  if (isLoading) {
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-3xl mx-auto">
        <div className="tm-skeleton h-40 w-full" />
        <div className="tm-skeleton h-24 w-full mt-6" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-3xl mx-auto">
        <EmptyState
          title="Profile not found"
          description="This tradie profile may have been removed or the link is incorrect."
        />
      </div>
    );
  }

  const initials = `${data.firstName.charAt(0)}${data.lastName.charAt(0)}`;
  const starCount = Math.round(data.avgRating);

  return (
    <div className="px-page-mobile md:px-page pt-28 pb-20 max-w-3xl mx-auto">
      <section className="card p-8">
        <div className="flex flex-col sm:flex-row sm:items-start gap-6">
          <span className="av av-lg">{initials}</span>
          <div className="flex-1 min-w-0">
            <h1 className="text-title text-ink">
              {data.firstName} {data.lastName}
            </h1>
            <p className="text-caption text-stone uppercase tracking-[0.08em] mt-1">
              {data.tradeType.replace("_", " ")}
            </p>

            <div className="flex flex-wrap items-center gap-2 mt-4">
              {data.totalReviews > 0 ? (
                <span className="badge b-n">
                  <span className="stars">
                    {Array.from({ length: starCount }).map((_, i) => (
                      <Icon key={i} name="star" size={12} />
                    ))}
                  </span>
                  {data.avgRating.toFixed(1)} · {data.totalReviews} reviews
                </span>
              ) : (
                <StatusBadge label="New to TradieMate" />
              )}
              {data.licenceVerified && (
                <StatusBadge
                  variant="brand"
                  icon={<Icon name="check-circle" size={12} />}
                  label="Licence verified"
                />
              )}
              {data.insuranceVerified && (
                <StatusBadge
                  variant="brand"
                  icon={<Icon name="file" size={12} />}
                  label="Insured"
                />
              )}
            </div>

            {data.hourlyRatePublic && data.hourlyRateCents && (
              <p className="text-item text-ink mt-4">
                From <span className="lia">{formatAUD(data.hourlyRateCents)}</span>/hr
              </p>
            )}
          </div>
        </div>
        {data.bio && <p className="text-body text-ink-muted mt-6">{data.bio}</p>}
      </section>

      <h2 className="sec-title mt-12 mb-4">Reviews</h2>
      {data.reviews.length === 0 ? (
        <EmptyState title="No reviews yet" description="Be the first to leave a review." />
      ) : (
        <div className="space-y-4">
          {data.reviews.map((review, i) => (
            <article key={i} className="card">
              <div className="flex items-center justify-between gap-4">
                <span className="stars">
                  {Array.from({ length: Math.round(review.rating) }).map((_, s) => (
                    <Icon key={s} name="star" size={14} />
                  ))}
                </span>
                <span className="text-caption text-stone">
                  {new Date(review.createdAt).toLocaleDateString("en-AU")}
                </span>
              </div>
              {review.comment && <p className="text-body text-ink mt-3">{review.comment}</p>}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
