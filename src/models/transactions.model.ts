import { Schema, model, Document } from "mongoose";

export interface ITransaction extends Document {
  userId: string;
  email: string;
  amount: number;
  description?: string;
  
  // Datos clave de Nuvei para auditoría y reembolsos
  nuvei_transaction_id: string; // El ID "tx_..." o "DF-..."
  authorization_code?: string; // Código de autorización bancaria
  status?: string;             // success, pending, failure
  status_detail?: number;      // 3 = Aprobada
  payment_date: Date;
  
  // Guardamos el token enmascarado por seguridad
  card_token?: string;

  // Added for requirements
  name?: string;
  currency?: string;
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
    
    // Datos clave de Nuvei para auditoría y reembolsos
    nuvei_transaction_id: { type: String, required: true }, 
    authorization_code: String, 
    status: String,             
    status_detail: Number,      
    payment_date: { type: Date, default: Date.now },
    
    // Guardamos el token enmascarado por seguridad
    card_token: String,

    // Added
    name: { type: String },
    currency: { type: String, default: "USD" },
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
