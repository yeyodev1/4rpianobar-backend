import { Schema, model, Document } from "mongoose";

export interface ITransaction extends Document {
  userId: string;
  email: string;
  amount: number;
  description?: string;
  currency: string;
  gateway: "nuvei" | "paymentez";

  // Generic gateway fields
  gateway_transaction_id: string;
  authorization_code?: string;
  status: string;             // success, pending, failure
  status_detail?: number;
  payment_date: Date;

  // Guardamos el token enmascarado por seguridad
  card_token?: string;

  name?: string;
  cedula?: string;
  refunds?: Array<{
    amount: number;
    status: string;
    date: Date;
    response: any;
  }>;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    userId: { type: String, required: true },
    email: { type: String, required: true },
    amount: { type: Number, required: true },
    description: String,
    currency: { type: String, default: "USD" },
    gateway: { type: String, enum: ["nuvei", "paymentez"], required: true },

    // Generic gateway fields
    gateway_transaction_id: { type: String, required: true },
    authorization_code: String,
    status: { type: String, required: true },
    status_detail: Number,
    payment_date: { type: Date, default: Date.now },

    // Guardamos el token enmascarado por seguridad
    card_token: String,

    name: { type: String },
    cedula: { type: String },
    refunds: [
      {
        amount: Number,
        status: String,
        date: { type: Date, default: Date.now },
        response: Schema.Types.Mixed,
      },
    ],
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

export const TransactionModel = model<ITransaction>("Transaction", TransactionSchema);
