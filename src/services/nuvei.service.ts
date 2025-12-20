import axios from "axios";
import crypto from "crypto";

interface INuveiConfig {
  appCodeClient: string;
  appKeyClient: string;
  appCodeServer: string;
  appKeyServer: string;
  env: string;
}

export class NuveiService {
  private config: INuveiConfig;
  private linkToPayConfig: INuveiConfig;
  private baseUrl: string;

  constructor() {
    this.config = {
      appCodeClient: process.env.NUVEI_APP_CODE_CLIENT || "",
      appKeyClient: process.env.NUVEI_APP_KEY_CLIENT || "",
      appCodeServer: process.env.NUVEI_APP_CODE_SERVER || "",
      appKeyServer: process.env.NUVEI_APP_KEY_SERVER || "",
      env: process.env.NUVEI_ENV || "staging",
    };

    this.linkToPayConfig = {
      appCodeClient: process.env.NUVEI_LINKTOPAY_APP_CODE_CLIENT || "",
      appKeyClient: process.env.NUVEI_LINKTOPAY_APP_KEY_CLIENT || "",
      appCodeServer: process.env.NUVEI_LINKTOPAY_APP_CODE_SERVER || "",
      appKeyServer: process.env.NUVEI_LINKTOPAY_APP_KEY_SERVER || "",
      env: process.env.NUVEI_ENV || "staging",
    };

    this.baseUrl =
      this.config.env === "prod"
        ? "https://ccapi.paymentez.com"
        : "https://ccapi-stg.paymentez.com";
  }

  private getAuthHeaders(isLinkToPay = false) {
    const config = isLinkToPay ? this.linkToPayConfig : this.config;
    const unixTimestamp = String(Math.floor(Date.now() / 1000));
    const uniqTokenString = config.appKeyServer + unixTimestamp;
    const uniqTokenHash = crypto
      .createHash("sha256")
      .update(uniqTokenString)
      .digest("hex");

    const authString = `${config.appCodeServer};${unixTimestamp};${uniqTokenHash}`;
    const authToken = Buffer.from(authString).toString("base64");

    return {
      "Auth-Token": authToken,
      "Content-Type": "application/json",
    };
  }

  async debitWithToken(
    user: { id: string; email: string },
    cardToken: string,
    amount: number,
    description: string,
    sessionId?: string
  ) {
    const url = `${this.baseUrl}/v2/transaction/debit`;
    const body: any = {
      user: {
        id: user.id,
        email: user.email,
      },
      card: {
        token: cardToken,
      },
      order: {
        amount: parseFloat(amount.toFixed(2)),
        description: description,
        vat: 0,
        dev_reference: `ORDER-${Date.now()}`,
      },
    };

    if (sessionId) body.user.session_id = sessionId;

    try {
      const response = await axios.post(url, body, {
        headers: this.getAuthHeaders(false),
      });
      return response.data;
    } catch (error: any) {
      console.error("Nuvei Debit Error:", error.response?.data || error.message);
      throw new Error(`Payment failed: ${JSON.stringify(error.response?.data || error.message)}`);
    }
  }

  async refund(transactionId: string, amount?: number) {
    const url = `${this.baseUrl}/v2/transaction/refund`;
    const body: any = {
      transaction: {
        id: transactionId,
      },
    };

    if (amount) {
      body.transaction.amount = parseFloat(amount.toFixed(2));
    }

    try {
      const response = await axios.post(url, body, {
        headers: this.getAuthHeaders(false),
      });
      return response.data;
    } catch (error: any) {
      console.error("Nuvei Refund Error:", error.response?.data || error.message);
      throw new Error(`Refund failed: ${JSON.stringify(error.response?.data || error.message)}`);
    }
  }

  async createLinkToPay(
    user: { id: string; email: string; name: string; phone: string },
    order: { amount: number; description: string; dev_reference: string }
  ) {
    const url = `${this.baseUrl}/v2/linktopay/init_order`;
    const body = {
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone
      },
      order: {
        amount: parseFloat(order.amount.toFixed(2)),
        description: order.description,
        dev_reference: order.dev_reference,
        vat: 0,
        tax_percentage: 0
      }
    };

    try {
      const response = await axios.post(url, body, {
        headers: this.getAuthHeaders(true),
      });
      return response.data;
    } catch (error: any) {
      console.error("Nuvei LinkToPay Error:", error.response?.data || error.message);
      throw new Error(`LinkToPay failed: ${JSON.stringify(error.response?.data || error.message)}`);
    }
  }

  async verifyTransaction(transactionId: string, type: string, value: string) {
    const url = `${this.baseUrl}/v2/transaction/verify`;
    const body = {
      transaction: {
        id: transactionId
      },
      type,
      value
    };

    try {
      const response = await axios.post(url, body, {
        headers: this.getAuthHeaders(false),
      });
      return response.data;
    } catch (error: any) {
      console.error("Nuvei Verify Error:", error.response?.data || error.message);
      throw new Error(`Verification failed: ${JSON.stringify(error.response?.data || error.message)}`);
    }
  }
}
