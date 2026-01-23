import { Schema, model, Document } from "mongoose";

export interface IVerificationCode extends Document {
  email: string;
  name?: string;
  cedula?: string;
  code: string;
  expiresAt: Date;
  used: boolean;
  purpose: "payment_verification";
}

const VerificationCodeSchema = new Schema<IVerificationCode>(
  {
    email: { type: String, required: true },
    name: { type: String },
    cedula: { type: String },
    code: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    used: { type: Boolean, default: false },
    purpose: { type: String, default: "payment_verification" },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index to expire documents after 10 minutes to clean up DB (even if we check 5 mins in logic)
VerificationCodeSchema.index({ createdAt: 1 }, { expireAfterSeconds: 600 });

export const VerificationCodeModel = model<IVerificationCode>("VerificationCode", VerificationCodeSchema);
