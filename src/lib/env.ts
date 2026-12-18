export function isValidClerkPublishableKey(key?: string): boolean {
  if (!key) {
    return false;
  }
  const trimmed = key.trim();
  return /^pk_(test|live)_/.test(trimmed) && !trimmed.includes("replace_me");
}

export function isValidConvexUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  const trimmed = url.trim();
  return (
    /^https?:\/\//.test(trimmed) && !trimmed.includes("your-deployment")
  );
}

export interface ClientEnvStatus {
  clerkConfigured: boolean;
  convexConfigured: boolean;
  isConfigured: boolean;
}

export function getClientEnvStatus(): ClientEnvStatus {
  const clerkConfigured = isValidClerkPublishableKey(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  );
  const convexConfigured = isValidConvexUrl(
    process.env.NEXT_PUBLIC_CONVEX_URL,
  );
  return {
    clerkConfigured,
    convexConfigured,
    isConfigured: clerkConfigured && convexConfigured,
  };
}
