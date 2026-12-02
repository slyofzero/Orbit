// Shown the moment you click through to a page Next hasn't fetched for this exact address yet (for example
// /practice/day?date=… when only /practice/day is prefetched). Having it lets the router reuse a page's
// prefetched copy for any query string, so the page changes at once instead of waiting on the host, and the
// page itself loads in behind this placeholder. Pages show their own Loading while their data arrives.
import { Loading } from "@/components/ui";

export default function AppLoading() {
  return <Loading />;
}
