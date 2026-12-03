import { useMemo } from "react";
import { navigate, refresh, useRoute } from "../router";

export function useSearchParams() {
  const { search } = useRoute();
  return useMemo(() => new URLSearchParams(search), [search]);
}

const router = { push: navigate, replace: navigate, refresh, back: () => history.back(), prefetch: () => {} };
export function useRouter() {
  return router;
}
