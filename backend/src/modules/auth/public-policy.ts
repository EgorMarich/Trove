// No email/SMS verification delivery adapter exists yet. Keep public registration
// and password reset closed in production rather than expose verification secrets.
export function publicContactDeliveryAvailable(nodeEnv = process.env.NODE_ENV) {
  return nodeEnv !== 'production'
}
export function registrationResponse<T>(result: {user:T; verificationType?: string; verificationCode?: string}, nodeEnv = process.env.NODE_ENV) {
  return {
    user: result.user,
    verificationType: result.verificationType,
    ...(publicContactDeliveryAvailable(nodeEnv) ? { demoOnlyVerificationCode: result.verificationCode } : {}),
  }
}
