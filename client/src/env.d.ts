export {};

declare global {
  interface Window {
    Razorpay: any; // official types are runtime-only for the SDK script
  }
}
