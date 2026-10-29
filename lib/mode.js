// Public build flag contains no credentials. Cloud checkout opens only after
// the payment implementation and business configuration are complete.
export const CLOUD = process.env.NEXT_PUBLIC_STORE_CLOUD === 'true';
