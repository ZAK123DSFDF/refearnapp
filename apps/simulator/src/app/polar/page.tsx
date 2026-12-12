import PolarPage from "@/components/pages/PolarPage";
import { getUserSubscription } from "@/app/polar/actions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page() {
  const userEmail = "zak@gmail.com";
  const subscription = await getUserSubscription(userEmail);

  return (
    <PolarPage
      userEmail={userEmail}
      isSubscribed={subscription.subscribed}
      subscriptionId={subscription.subscriptionId}
      currentProductId={subscription.currentProductId}
    />
  );
}
