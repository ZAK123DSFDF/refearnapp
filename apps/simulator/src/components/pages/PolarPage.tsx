"use client";

import { useEffect, useState } from "react";
import {
  changeSubscriptionPlan,
  createCheckoutSession,
  getAllAvailablePromos,
} from "@/app/polar/actions";
import { initRefearnapp, trackSignup } from "@refearnapp/js";

interface Props {
  userEmail: string;
  isSubscribed: boolean;
  subscriptionId: string | null;
  currentProductId: string | null;
}

interface Promo {
  id: string;
  code: string;
  name: string;
  label: string;
}

export default function PolarPage({
  userEmail,
  isSubscribed,
  subscriptionId,
  currentProductId,
}: Props) {
  const [loadingProduct, setLoadingProduct] = useState<string | null>(null);
  const [useTrial, setUseTrial] = useState(false);
  const [trialInput] = useState("14");
  const [isTracking, setIsTracking] = useState(false);
  const [availablePromos, setAvailablePromos] = useState<Promo[]>([]);
  const [selectedPromoString, setSelectedPromoString] = useState<string | null>(
    null,
  );

  const BASIC_ID = process.env.NEXT_PUBLIC_POLAR_PRODUCT_BASIC_ID!;
  const PRO_ID = process.env.NEXT_PUBLIC_POLAR_PRODUCT_PRO_ID!;
  const LIFETIME_ID = process.env.NEXT_PUBLIC_POLAR_PRODUCT_LIFETIME_ID!;

  useEffect(() => {
    const hostname = window.location.hostname;

    const isLocal =
      hostname === "simulator.test" ||
      hostname.endsWith(".test") ||
      hostname === "localhost" ||
      hostname === "127.0.0.1";

    const devUrl = isLocal ? "http://127.0.0.1:8787" : "https://refearnapp.com";

    console.log(`🚀 Tracking initialized on: ${hostname}`);
    console.log(`🔗 Target Worker URL: ${devUrl}`);

    initRefearnapp(devUrl);
    getAllAvailablePromos().then(setAvailablePromos);
  }, []);

  async function handleManualTrack() {
    setIsTracking(true);
    try {
      const result = await trackSignup(userEmail);

      if (result.success) {
        alert(`Success! ${userEmail} linked to affiliate.`);
      } else {
        alert(
          `Tracking failed: ${result.reason || "Check if you have an affiliate cookie"}`,
        );
      }
    } catch (err) {
      console.error("Tracking Error:", err);
      alert("Network error while tracking.");
    } finally {
      setIsTracking(false);
    }
  }

  // withTrial is only true for the subscription products
  async function handleCheckout(productId: string, withTrial: boolean) {
    setLoadingProduct(productId);
    try {
      const days = parseInt(trialInput);
      const dynamicTrial =
        useTrial && withTrial && !isNaN(days) ? Math.max(1, days) : undefined;

      const { url } = await createCheckoutSession(
        userEmail,
        productId,
        dynamicTrial,
        selectedPromoString || undefined,
      );

      if (url) window.location.href = url;
    } catch (err) {
      console.error(err);
      alert("Could not create the Polar checkout. Check the server logs.");
    } finally {
      setLoadingProduct(null);
    }
  }

  async function handleUpdatePlan(productId: string, label: string) {
    if (!subscriptionId || productId === currentProductId) return;
    setLoadingProduct(`update-${productId}`);
    try {
      const res = await changeSubscriptionPlan(subscriptionId, productId);
      if (res.success) alert(`Successfully switched to ${label}!`);
    } catch (err) {
      console.error(err);
      alert("Update failed. Make sure you have an active subscription.");
    } finally {
      setLoadingProduct(null);
    }
  }

  return (
    <div className="flex flex-col gap-8 p-8 max-w-md mx-auto">
      <h1 className="text-xl font-bold text-gray-800">Polar (sandbox)</h1>

      {/* 🎟️ Promotion selection */}
      {!isSubscribed && availablePromos.length > 0 && (
        <section className="bg-white border-2 border-dashed border-gray-200 rounded-xl p-4">
          <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">
            Available Deals
          </h3>
          <div className="flex flex-col gap-2">
            <label
              className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-all ${!selectedPromoString ? "border-blue-500 bg-blue-50" : "border-gray-100 hover:bg-gray-50"}`}
            >
              <span className="text-sm font-medium">None / Manual Entry</span>
              <input
                type="radio"
                name="promo"
                className="hidden"
                checked={!selectedPromoString}
                onChange={() => setSelectedPromoString(null)}
              />
            </label>

            {availablePromos.map((promo) => (
              <label
                key={promo.id}
                className={`flex items-center justify-between p-3 border rounded-lg cursor-pointer transition-all ${selectedPromoString === promo.code ? "border-green-500 bg-green-50" : "border-gray-100 hover:bg-gray-50"}`}
              >
                <div className="flex flex-col">
                  <span className="text-sm font-bold text-green-700">
                    {promo.code}
                  </span>
                  <span className="text-xs text-gray-500">{promo.label}</span>
                </div>
                <input
                  type="radio"
                  name="promo"
                  className="hidden"
                  checked={selectedPromoString === promo.code}
                  onChange={() => setSelectedPromoString(promo.code)}
                />
              </label>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        {/* Trial Toggle */}
        {!isSubscribed && (
          <div className="flex items-center gap-3 p-4 bg-blue-50 border border-blue-200 rounded-lg">
            <input
              type="checkbox"
              id="trial-toggle"
              checked={useTrial}
              onChange={(e) => setUseTrial(e.target.checked)}
              className="w-5 h-5 cursor-pointer"
            />
            <label
              htmlFor="trial-toggle"
              className="text-sm font-medium text-blue-800 cursor-pointer"
            >
              Add {trialInput || "0"}-day free trial (subscriptions only)
            </label>
          </div>
        )}

        {/* One-Time Payment */}
        <div className="border p-4 rounded-lg shadow-sm">
          <p className="font-semibold text-gray-700">Lifetime Access</p>
          <button
            onClick={() => handleCheckout(LIFETIME_ID, false)}
            disabled={!!loadingProduct}
            className="w-full mt-2 bg-blue-500 text-white px-4 py-2 rounded hover:bg-blue-600 disabled:bg-gray-400 font-medium"
          >
            {loadingProduct === LIFETIME_ID ? "Processing..." : "Buy Once"}
          </button>
        </div>

        <h2 className="text-xl font-bold border-b pb-2 text-gray-800">
          New Customers
        </h2>

        {/* $20 Subscription */}
        <div className="border p-4 rounded-lg shadow-sm border-green-200 bg-green-50">
          <p className="font-semibold text-green-800">Basic Plan - $20/mo</p>
          <button
            onClick={() => handleCheckout(BASIC_ID, true)}
            disabled={!!loadingProduct || isSubscribed}
            className="w-full mt-2 bg-green-600 text-white px-4 py-2 rounded disabled:bg-gray-400"
          >
            {isSubscribed ? "Already Subscribed" : "Subscribe for $20"}
          </button>
        </div>

        {/* $40 Subscription */}
        <div className="border p-4 rounded-lg shadow-sm border-purple-200 bg-purple-50">
          <p className="font-semibold text-purple-800">Pro Plan - $40/mo</p>
          <button
            onClick={() => handleCheckout(PRO_ID, true)}
            disabled={!!loadingProduct || isSubscribed}
            className="w-full mt-2 bg-purple-600 text-white px-4 py-2 rounded disabled:bg-gray-400"
          >
            {isSubscribed ? "Already Subscribed" : "Subscribe for $40"}
          </button>
        </div>
      </section>

      {/* Management Section */}
      {isSubscribed && (
        <section className="space-y-4 bg-gray-100 p-4 rounded-xl">
          <h2 className="text-lg font-bold text-gray-700">
            Manage Existing Plan
          </h2>
          <div className="flex gap-2">
            <button
              onClick={() => handleUpdatePlan(BASIC_ID, "Basic")}
              disabled={!!loadingProduct || currentProductId === BASIC_ID}
              className="flex-1 text-sm bg-white border border-green-600 px-2 py-2 rounded disabled:opacity-30"
            >
              {currentProductId === BASIC_ID ? "Current Plan" : "Switch to $20"}
            </button>
            <button
              onClick={() => handleUpdatePlan(PRO_ID, "Pro")}
              disabled={!!loadingProduct || currentProductId === PRO_ID}
              className="flex-1 text-sm bg-white border border-purple-600 px-2 py-2 rounded disabled:opacity-30"
            >
              {currentProductId === PRO_ID ? "Current Plan" : "Switch to $40"}
            </button>
          </div>
        </section>
      )}

      <section className="bg-blue-50 border border-blue-200 rounded-xl p-4">
        <h3 className="text-xs font-bold text-blue-600 uppercase mb-2">
          Affiliate Tracking
        </h3>
        <button
          onClick={handleManualTrack}
          disabled={isTracking}
          className="w-full py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {isTracking ? "Linking..." : `Track ${userEmail}`}
        </button>
      </section>
    </div>
  );
}
