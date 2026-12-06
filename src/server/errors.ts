/** An error whose message is safe and useful to show the shop owner. */
export class AdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdminError";
  }
}
