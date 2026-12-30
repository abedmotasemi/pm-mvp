import { useState } from "react";
import { errorMessage } from "@/lib/api";

/** Runs one request at a time, and keeps its error message for display. */
export const useAction = () => {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Resolves to whether the action succeeded. */
  const run = async (action: () => Promise<unknown>) => {
    setIsBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, error, run };
};
