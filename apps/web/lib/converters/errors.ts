export class ConversionError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ConversionError";
    this.status = status;
  }
}
