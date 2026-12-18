"use client";

import { ClerkProvider, useAuth } from "@clerk/nextjs";
import {
  ConvexReactClient,
  useConvexAuth,
  useMutation,
} from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { getClientEnvStatus, type ClientEnvStatus } from "@/lib/env";
import { api } from "../../convex/_generated/api";

const BackendConfigContext = createContext<ClientEnvStatus>({
  clerkConfigured: false,
  convexConfigured: false,
  isConfigured: false,
});

export function useBackendConfig(): ClientEnvStatus {
  return useContext(BackendConfigContext);
}

function UserSyncEffect() {
  const { isAuthenticated } = useConvexAuth();
  const upsertCurrentUser = useMutation(api.users.upsertCurrentUser);
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated) {
      syncedRef.current = false;
      return;
    }
    if (syncedRef.current) {
      return;
    }
    syncedRef.current = true;
    void upsertCurrentUser({}).catch(() => {
      syncedRef.current = false;
    });
  }, [isAuthenticated, upsertCurrentUser]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  const envStatus = useMemo(() => getClientEnvStatus(), []);
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "";

  const convexClient = useMemo(() => {
    if (!envStatus.isConfigured) {
      return null;
    }
    return new ConvexReactClient(convexUrl);
  }, [envStatus.isConfigured, convexUrl]);

  if (!envStatus.isConfigured || !convexClient) {
    return (
      <BackendConfigContext.Provider value={envStatus}>
        {children}
      </BackendConfigContext.Provider>
    );
  }

  return (
    <BackendConfigContext.Provider value={envStatus}>
      <ClerkProvider>
        <ConvexProviderWithClerk client={convexClient} useAuth={useAuth}>
          <UserSyncEffect />
          {children}
        </ConvexProviderWithClerk>
      </ClerkProvider>
    </BackendConfigContext.Provider>
  );
}
