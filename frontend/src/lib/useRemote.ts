import { useCallback, useEffect, useState } from "react";
import { errorMessage } from "@/lib/api";

/** Loads data when the component mounts. The fetcher must be a stable function. */
export const useRemote = <T>(fetcher: () => Promise<T>) => {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const next = await fetcher();
      setData(next);
      setError(null);
    } catch (error) {
      setError(errorMessage(error));
    }
  }, [fetcher]);

  useEffect(() => {
    const load = async () => {
      await reload();
    };
    void load();
  }, [reload]);

  return { data, error, reload };
};
