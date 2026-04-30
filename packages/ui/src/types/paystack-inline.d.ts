declare module "@paystack/inline-js" {
  interface TransactionCallbacks {
    onSuccess?: () => void;
    onCancel?: () => void;
  }

  export default class PaystackPop {
    resumeTransaction(accessCode: string, callbacks?: TransactionCallbacks): void;
  }
}
