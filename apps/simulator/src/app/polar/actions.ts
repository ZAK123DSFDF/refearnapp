"use server";

import { cookies } from "next/headers";
import { polar, polarRest } from "@/lib/polar";

const isProduction = process.env.NODE_ENV === "production";
const productionBaseUrl = "https://better-auth-pi.vercel.app";
const localBaseUrl =
  process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";
const baseUrl = isProduction ? productionBaseUrl : localBaseUrl;

export async function getUserSubscription(email: string) {
  try {
    const res = await polarRest<{ items: any[] }>(
      "/v1/subscriptions/?active=true&limit=100&sorting=-started_at",
    );
    const sub = res.items.find(
      (s) => s.customer?.email?.toLowerCase() === email.toLowerCase(),
    );
    if (!sub) {
      return { subscribed: false, currentProductId: null, subscriptionId: null };
    }
    return {
      subscribed: true,
      currentProductId: sub.product_id as string,
      subscriptionId: sub.id as string,
    };
  } catch (err) {
    console.error("getUserSubscription failed:", err);
    return { subscribed: false, currentProductId: null, subscriptionId: null };
  }
}

export async function getAllAvailablePromos() {
  try {
    const res = await polarRest<{ items: any[] }>("/v1/discounts/?limit=100");
    const now = Date.now();

    return res.items
      .filter(
        (d) =>
          d.code && !(d.ends_at && new Date(d.ends_at).getTime() <= now),
      )
      .map((d) => {
        let label = "Discount";
        if (d.type === "percentage") {
          label = `${(d.basis_points ?? 0) / 100}% Discount`;
        } else if (d.amounts?.usd) {
          label = `$${(d.amounts.usd / 100).toFixed(2)} off`;
        }
        return {
          id: d.id as string,
          code: d.code as string,
          name: (d.name as string) || (d.code as string),
          label,
        };
      });
  } catch (err) {
    console.error("getAllAvailablePromos failed:", err);
    return [];
  }
}

// 🟦 Buy (subscription or one-time, decided by the product in Polar)
export async function createCheckoutSession(
  userEmail: string,
  productId: string,
  trialDays?: number,
  selectedPromoCode?: string,
) {
  const cookieStore = await cookies();
  const affiliateCookie = cookieStore.get("refearnapp_affiliate_cookie");

  // JSON string: {"code","commissionType","commissionValue","email"}
  const affiliateCode = affiliateCookie
    ? decodeURIComponent(affiliateCookie.value)
    : null;

  // Pre-apply a specific discount if the user picked one, otherwise let them type a code
  let discountId: string | undefined;
  if (selectedPromoCode) {
    const promos = await getAllAvailablePromos();
    discountId = promos.find((p) => p.code === selectedPromoCode)?.id;
  }

  const checkout = await polar.checkouts.create({
    products: [productId],
    customer_email: userEmail,
    success_url: `${baseUrl}/success?checkout_id={CHECKOUT_ID}`,
    metadata: {
      ...(affiliateCode && { refearnapp_affiliate_code: affiliateCode }),
    },
    ...(discountId
      ? { discount_id: discountId }
      : { allow_discount_codes: true }),
    ...(trialDays && trialDays > 0
      ? { trial_interval: "day" as const, trial_interval_count: trialDays }
      : {}),
  });

  return { url: checkout.url };
}

// 🟩 Switch plan
export async function changeSubscriptionPlan(
  subscriptionId: string,
  newProductId: string,
) {
  await polarRest(`/v1/subscriptions/${subscriptionId}`, {
    method: "PATCH",
    body: { product_id: newProductId, proration_behavior: "invoice" },
  });
  return { success: true };
}
