import axios from "axios";
import crypto from "crypto";

interface PaymentezUser {
  id: string;
  email: string;
}

export interface PaymentezOrder {
  amount: number;
  description: string;
  dev_reference: string;
  vat?: number;
  taxable_amount?: number;
  tax_percentage?: number;
}

export class PaymentezService {
  private applicationCode: string;
  private applicationKey: string;
  private baseUrl: string;

  constructor() {
    this.applicationCode = process.env.PAYMENTEZ_APP_CODE || "";
    this.applicationKey = process.env.PAYMENTEZ_APP_KEY || "";
    // Default to staging if not specified
    const env = process.env.PAYMENTEZ_ENV || "stg";
    this.baseUrl = env === "prod"
      ? "https://ccapi.paymentez.com"
      : "https://ccapi-stg.paymentez.com";
  }

  /**
   * Generates the custom Auth-Token header required by Paymentez/Nuvei.
   * Algorithm:
   * 1. Get Unix Timestamp.
   * 2. Hash = SHA256(APP_KEY + TIMESTAMP).
   * 3. Token = Base64(APP_CODE;TIMESTAMP;HASH).
   */
  private generateAuthToken(): string {
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const hash = crypto
      .createHash("sha256")
      .update(this.applicationKey + timestamp)
      .digest("hex");

    const combined = `${this.applicationCode};${timestamp};${hash}`;
    return Buffer.from(combined).toString("base64");
  }

  /**
   * Processes a charge using a card token (Debit with Token).
   */
  async processCharge(token: string, order: PaymentezOrder, user: PaymentezUser) {
    const url = `${this.baseUrl}/v2/transaction/debit/`;
    const authToken = this.generateAuthToken();

    const payload = {
      user: {
        id: user.id,
        email: user.email,
      },
      order: {
        amount: order.amount,
        description: order.description,
        dev_reference: order.dev_reference,
        vat: order.vat !== undefined ? order.vat : 0,
        taxable_amount: order.taxable_amount,
        tax_percentage: order.tax_percentage
      },
      card: {
        token: token,
      },
    };

    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in processCharge:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }

  /**
   * Processes a refund for a transaction.
   */
  async refundCharge(transactionId: string, amount?: number) {
    const url = `${this.baseUrl}/v2/transaction/refund/`;
    const authToken = this.generateAuthToken();

    const payload: any = {
      transaction: {
        id: transactionId,
      },
    };

    if (amount) {
      payload.order = { amount };
    }

    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in refundCharge:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }

  /**
   * Lists all cards associated with a user.
   */
  async listCards(userId: string) {
    const url = `${this.baseUrl}/v2/card/list?uid=${userId}`;
    const authToken = this.generateAuthToken();

    try {
      const response = await axios.get(url, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in listCards:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }

  /**
   * Deletes a specific card for a user.
   */
  async deleteCard(userId: string, token: string) {
    const url = `${this.baseUrl}/v2/card/delete/`;
    const authToken = this.generateAuthToken();

    const payload = {
      card: {
        token: token,
      },
      user: {
        id: userId,
      },
    };

    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in deleteCard:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }

  /**
   * Verifies OTP for a pending transaction (e.g., Diners Club cards).
   */
  async verifyOTP(userId: string, transactionId: string, otp: string) {
    const url = `${this.baseUrl}/v2/transaction/verify`;
    const authToken = this.generateAuthToken();

    const payload = {
      user: {
        id: userId,
      },
      transaction: {
        id: transactionId,
      },
      type: "BY_OTP",
      value: otp,
    };

    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in verifyOTP:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }

  /**
   * Initializes a payment reference for Paymentez Checkout.
   * This reference is used by the frontend to open the Checkout modal.
   */
  async initReference(order: PaymentezOrder, user: PaymentezUser) {
    const url = `${this.baseUrl}/v2/transaction/init_reference/`;
    const authToken = this.generateAuthToken();

    const payload = {
      user: {
        id: user.id,
        email: user.email,
      },
      order: {
        amount: order.amount,
        description: order.description,
        dev_reference: order.dev_reference,
        vat: order.vat !== undefined ? order.vat : 0,
        taxable_amount: order.taxable_amount,
        tax_percentage: order.tax_percentage
      },
      conf: {
        theme: {
          logo: "https://cdn.paymentez.com/img/nv/nuvei_logo.png",
          primary_color: "#C800A1",
          secondary_color: "#C800A1"
        }
      },
    };

    try {
      const response = await axios.post(url, payload, {
        headers: {
          "Content-Type": "application/json",
          "Auth-Token": authToken,
        },
      });

      return response.data;
    } catch (error: any) {
      console.error("[PaymentezService] Error in initReference:", error.response?.data || error.message);
      throw error.response?.data || error;
    }
  }
}

