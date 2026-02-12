import type { Request, Response, NextFunction } from "express";
import { HttpStatusCode } from "axios";
import { models } from "../models";
import { PaymentezService } from "../services/paymentez.service";
import { EmailService } from "../services/email.service";
import { v4 as uuidv4 } from "uuid";

const paymentezService = new PaymentezService();
const emailService = new EmailService();

export async function requestPaymentVerification(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, name, cedula } = req.body;

    if (!email) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Email is required to send verification code.",
      });
      return;
    }

    // Generate 6 digit code
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes

    // Try to find an existing userId for this email in previous transactions
    const existingTransaction = await models.transactions.findOne({ email }).sort({ createdAt: -1 });
    const resolvedUserId = existingTransaction?.userId || null;

    // Save to DB
    await models.verificationCodes.create({
      email,
      name,
      cedula,
      code,
      expiresAt,
      purpose: "payment_verification",
    });

    // Send Email
    await emailService.sendVerificationCode(email, name || "User", code, "5 minutos");

    res.status(HttpStatusCode.Ok).send({
      message: "Verification code sent successfully.",
      userId: resolvedUserId, // This allows the frontend to list cards if it's an existing user
    });
    return;
  } catch (error: any) {
    console.error("[PaymentController] Error requesting verification:", error);
    res.status(HttpStatusCode.InternalServerError).send({
      message: "Failed to send verification email.",
      error: error.message || error
    });
    return;
  }
}

export async function processPaymentezPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const {
      token,
      amount,
      email,
      userId,
      description,
      name,
      cedula,
      verificationCode,
      vat,
      taxableAmount,
      taxPercentage
    } = req.body;

    // Basic validation
    if (!token || !amount || !email || !userId || !verificationCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Missing required payment fields: token, amount, email, userId, and verificationCode are required.",
      });
      return;
    }

    // Verify code
    const vCode = await models.verificationCodes.findOne({
      email,
      code: verificationCode,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    // Mark code as used
    vCode.used = true;
    await vCode.save();

    // Process charge via real Paymentez service
    const paymentezResponse = await paymentezService.processCharge(
      token,
      {
        amount,
        description: description || "4R Pianobar - Payment",
        dev_reference: uuidv4(), // Unique reference for this attempt
        vat: vat !== undefined ? vat : 0,
        taxable_amount: taxableAmount !== undefined ? taxableAmount : amount,
        tax_percentage: taxPercentage !== undefined ? taxPercentage : 0
      },
      {
        id: userId,
        email: email,
      }
    );

    // Paymentez success is status: "success" and status_detail: 3
    if (paymentezResponse.transaction?.status === "success" && paymentezResponse.transaction?.status_detail === 3) {
      // Save to database
      const newTransaction = await models.transactions.create({
        userId,
        email,
        amount,
        description: description || "Paymentez Payment",
        name: name || "",
        cedula: cedula || vCode.cedula || "", // Use provided cedula or fallback to verification code's
        currency: "USD",
        gateway: "paymentez",
        gateway_transaction_id: paymentezResponse.transaction.id,
        authorization_code: paymentezResponse.transaction.authorization_code,
        status: "success",
        status_detail: paymentezResponse.transaction.status_detail,
        payment_date: new Date(paymentezResponse.transaction.payment_date),
        card_token: paymentezResponse.card?.token || token,
      });

      // Send confirmation email asynchronously
      emailService.sendPaymentConfirmation(
        email,
        name || "User",
        paymentezResponse.transaction.id,
        paymentezResponse.transaction.authorization_code,
        amount,
        "USD"
      ).catch(err => console.error("Error sending confirmation email after success:", err));

      // Notify admin
      emailService.sendOrderNotificationToAdmin(
        name || "User",
        paymentezResponse.transaction.id,
        paymentezResponse.transaction.authorization_code,
        amount,
        "USD"
      ).catch(err => console.error("Error sending admin notification after success:", err));

      res.status(HttpStatusCode.Ok).send({
        message: "Payment processed successfully.",
        transaction: newTransaction,
        gateway_response: paymentezResponse
      });
      return;
    } else {
      // Handle unsuccessful transaction but successful API call (e.g., declined)
      res.status(HttpStatusCode.PaymentRequired).send({
        message: "Transaction was not approved.",
        detail: paymentezResponse.transaction?.message || "Check status detail",
        gateway_response: paymentezResponse
      });
      return;
    }
  } catch (error: any) {
    console.error("[PaymentController] Error processing Paymentez payment:", error);

    // If it's an error from the Paymentez API (caught in service)
    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function refundPaymentezPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { transactionId, amount } = req.body;

    if (!transactionId) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Transaction ID is required for refund.",
      });
      return;
    }

    const refundResponse = await paymentezService.refundCharge(transactionId, amount);

    if (refundResponse.status === "success") {
      // Update transaction in database
      const updatedTransaction = await models.transactions.findOneAndUpdate(
        { gateway_transaction_id: transactionId },
        {
          $push: {
            refunds: {
              amount: amount || 0,
              status: "success",
              date: new Date(),
              response: refundResponse
            }
          }
        },
        { new: true } // Get the updated document to access user info
      );

      // Send refund email asynchronously if we have user info
      if (updatedTransaction) {
        emailService.sendRefundConfirmation(
          updatedTransaction.email,
          updatedTransaction.name || "User",
          transactionId,
          amount || updatedTransaction.amount, // If amount not provided in body, assume full refund of original amount
          "USD"
        ).catch(err => console.error("Error sending refund confirmation email:", err));
      }

      res.status(HttpStatusCode.Ok).send({
        message: "Refund processed successfully.",
        refund: refundResponse
      });
      return;
    } else {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Refund failed.",
        gateway_response: refundResponse
      });
      return;
    }
  } catch (error: any) {
    console.error("[PaymentController] Error processing Paymentez refund:", error);

    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function listUserCards(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.params;

    if (!userId) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "User ID is required.",
      });
      return;
    }

    const { email, code } = req.query;

    if (!email || !code) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Email and verification code are required to view saved cards.",
      });
      return;
    }

    const vCode = await models.verificationCodes.findOne({
      email: email as string,
      code: code as string,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    const cardsResponse = await paymentezService.listCards(userId);

    res.status(HttpStatusCode.Ok).send({
      message: "User cards retrieved successfully.",
      ...cardsResponse
    });
    return;
  } catch (error: any) {
    console.error("[PaymentController] Error listing user cards:", error);

    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function deleteUserCard(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, token } = req.params;

    if (!userId || !token) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "User ID and Card Token are required.",
      });
      return;
    }

    const { email, code } = req.query;

    if (!email || !code) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Email and verification code are required to delete a card.",
      });
      return;
    }

    const vCode = await models.verificationCodes.findOne({
      email: email as string,
      code: code as string,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    const deleteResponse = await paymentezService.deleteCard(userId, token);

    if (
      deleteResponse.status === "success" ||
      deleteResponse.message?.toLowerCase() === "card deleted"
    ) {
      res.status(HttpStatusCode.Ok).send({
        message: "Card deleted successfully.",
        gateway_response: deleteResponse
      });
      return;
    } else {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Failed to delete card.",
        gateway_response: deleteResponse
      });
      return;
    }
  } catch (error: any) {
    console.error("[PaymentController] Error deleting user card:", error);

    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function listUserTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId } = req.params;

    if (!userId) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "User ID is required.",
      });
      return;
    }

    const { email, code } = req.query;

    if (!email || !code) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Email and verification code are required to view transaction history.",
      });
      return;
    }

    const vCode = await models.verificationCodes.findOne({
      email: email as string,
      code: code as string,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    // Find all transactions for this user, sorted by newest first
    const transactions = await models.transactions.find({
      userId,
      gateway: "paymentez"
    }).sort({ createdAt: -1 });

    res.status(HttpStatusCode.Ok).send({
      message: "User transactions retrieved successfully.",
      count: transactions.length,
      transactions
    });
    return;
  } catch (error: any) {
    console.error("[PaymentController] Error listing user transactions:", error);
    next(error);
  }
}

export async function verifyPaymentezOTP(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, transactionId, email, code, otp } = req.body;

    // Validate required fields
    if (!userId || !transactionId || !email || !code || !otp) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Missing required fields: userId, transactionId, email, code, and otp are required.",
      });
      return;
    }

    // Verify security code
    const vCode = await models.verificationCodes.findOne({
      email,
      code,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    // Call Paymentez OTP verification
    const verificationResponse = await paymentezService.verifyOTP(userId, transactionId, otp);

    // Check if verification was successful
    const isSuccess =
      (verificationResponse.transaction?.status === "success" ||
        verificationResponse.transaction?.status === "approved") &&
      verificationResponse.transaction?.status_detail === 3;

    if (isSuccess) {
      // Update the pending transaction in database
      const updatedTransaction = await models.transactions.findOneAndUpdate(
        {
          gateway_transaction_id: transactionId,
          gateway: "paymentez"
        },
        {
          status: "success",
          status_detail: verificationResponse.transaction.status_detail,
          authorization_code: verificationResponse.transaction.authorization_code,
          payment_date: new Date(verificationResponse.transaction.payment_date || Date.now()),
        },
        { new: true }
      );

      if (!updatedTransaction) {
        res.status(HttpStatusCode.NotFound).send({
          message: "Transaction not found in database.",
        });
        return;
      }

      // Send payment confirmation email asynchronously
      emailService.sendPaymentConfirmation(
        updatedTransaction.email,
        updatedTransaction.name || "User",
        transactionId,
        verificationResponse.transaction.authorization_code,
        updatedTransaction.amount,
        updatedTransaction.currency
      ).catch(err => console.error("Error sending confirmation email after OTP verification:", err));

      // Notify admin
      emailService.sendOrderNotificationToAdmin(
        updatedTransaction.name || "User",
        transactionId,
        verificationResponse.transaction.authorization_code,
        updatedTransaction.amount,
        updatedTransaction.currency
      ).catch(err => console.error("Error sending admin notification after OTP verification:", err));

      res.status(HttpStatusCode.Ok).send({
        message: "OTP verified successfully.",
        transaction: updatedTransaction,
        gateway_response: verificationResponse
      });
      return;
    } else {
      res.status(HttpStatusCode.PaymentRequired).send({
        message: "OTP verification failed.",
        detail: verificationResponse.transaction?.message || verificationResponse.message || "Invalid OTP",
        gateway_response: verificationResponse
      });
      return;
    }
  } catch (error: any) {
    console.error("[PaymentController] Error verifying OTP:", error);

    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function initPaymentezReference(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, email, amount, description, verificationCode, vat, taxableAmount, taxPercentage } = req.body;

    // Validate required fields
    if (!userId || !email || !amount || !description || !verificationCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Missing required fields: userId, email, amount, description, and verificationCode are required.",
      });
      return;
    }

    // Verify security code
    const vCode = await models.verificationCodes.findOne({
      email,
      code: verificationCode,
      purpose: "payment_verification",
      used: false,
      expiresAt: { $gt: new Date() },
    });

    if (!vCode) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Invalid or expired verification code.",
      });
      return;
    }

    // Generate unique dev_reference
    const devReference = `order_${Date.now()}`;

    // Initialize Paymentez Checkout reference
    const referenceResponse = await paymentezService.initReference(
      {
        amount,
        description,
        dev_reference: devReference,
        vat: vat !== undefined ? vat : 0,
        taxable_amount: taxableAmount !== undefined ? taxableAmount : amount,
        tax_percentage: taxPercentage !== undefined ? taxPercentage : 0
      },
      {
        id: userId,
        email: email,
      }
    );

    // Return the reference to the frontend
    res.status(HttpStatusCode.Ok).send({
      reference: referenceResponse.reference,
      message: "Reference created successfully.",
    });
    return;
  } catch (error: any) {
    console.error("[PaymentController] Error initializing reference:", error);

    if (error.error) {
      res.status(HttpStatusCode.InternalServerError).send({
        message: "Paymentez API Error",
        error: error.error
      });
      return;
    }

    next(error);
  }
}

export async function savePaymentezTransaction(req: Request, res: Response, next: NextFunction) {
  try {
    let { userId, email, transaction, name, cedula } = req.body;

    // Validate required fields
    // NOTE: userId is no longer strictly required from frontend; we can resolve it.
    if (!email || !transaction) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Missing required fields: email and transaction object are required.",
      });
      return;
    }

    // Resolve userId if not provided
    if (!userId) {
      // Try to find an existing userId for this email in previous transactions
      const existingTransaction = await models.transactions.findOne({ email }).sort({ createdAt: -1 });
      if (existingTransaction && existingTransaction.userId) {
        userId = existingTransaction.userId;
      } else {
        // Generate a new guest ID
        userId = `guest_${uuidv4()}`;
      }
    }

    // Check if transaction already exists to avoid duplicates
    const existingTransaction = await models.transactions.findOne({
      gateway_transaction_id: transaction.id,
      gateway: "paymentez"
    });

    if (existingTransaction) {
      res.status(HttpStatusCode.Ok).send({
        message: "Transaction already saved.",
        transaction: existingTransaction
      });
      return;
    }

    // Create new transaction record
    const newTransaction = await models.transactions.create({
      userId,
      email,
      amount: transaction.amount,
      description: transaction.product_description || transaction.description || "Paymentez Checkout Payment",
      name: name || "",
      cedula: cedula || "",
      currency: "USD",
      gateway: "paymentez",
      gateway_transaction_id: transaction.id,
      authorization_code: transaction.authorization_code,
      status: transaction.status,
      status_detail: transaction.status_detail,
      payment_date: transaction.payment_date ? new Date(transaction.payment_date) : new Date(),
      // In checkout flow we might not have the card token directly in the first response, or it's optional
      card_token: transaction.card?.token || undefined,
    });

    // Send confirmation email asynchronously
    emailService.sendPaymentConfirmation(
      email,
      name || "User",
      transaction.id,
      transaction.authorization_code,
      transaction.amount,
      "USD"
    ).catch(err => console.error("Error sending confirmation email after saving transaction:", err));

    // Notify admin
    emailService.sendOrderNotificationToAdmin(
      name || "User",
      transaction.id,
      transaction.authorization_code,
      transaction.amount,
      "USD"
    ).catch(err => console.error("Error sending admin notification after saving transaction:", err));

    res.status(HttpStatusCode.Ok).send({
      message: "Transaction saved successfully.",
      transaction: newTransaction
    });
    return;

  } catch (error: any) {
    console.error("[PaymentController] Error saving transaction:", error);
    next(error);
  }
}


export async function receivePaymentezWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const { transaction } = req.body;

    console.log("[PaymentController] Webhook received:", JSON.stringify(req.body));

    if (!transaction || !transaction.id) {
      res.status(HttpStatusCode.BadRequest).send({ message: "Invalid payload" });
      return;
    }

    // Find existing transaction to check previous status
    const existingTransaction = await models.transactions.findOne({ gateway_transaction_id: transaction.id });

    if (!existingTransaction) {
      console.warn(`[PaymentController] Webhook: Transaction ${transaction.id} not found.`);
      res.status(HttpStatusCode.Ok).send({ message: "Transaction not found, but received." });
      return;
    }

    // Check if status changed to success from non-success
    const wasSuccess = existingTransaction.status === "success" && existingTransaction.status_detail === 3;
    const isNowSuccess = transaction.status === "success" && transaction.status_detail === 3;

    // Update transaction
    existingTransaction.status = transaction.status;
    existingTransaction.status_detail = transaction.status_detail;
    existingTransaction.authorization_code = transaction.authorization_code;
    if (transaction.payment_date) {
      existingTransaction.payment_date = new Date(transaction.payment_date);
    }

    await existingTransaction.save();

    // Send email only if it becomes successful and wasn't before
    if (isNowSuccess && !wasSuccess) {
      emailService.sendPaymentConfirmation(
        existingTransaction.email,
        existingTransaction.name || "User",
        transaction.id,
        transaction.authorization_code,
        existingTransaction.amount,
        existingTransaction.currency
      ).catch(err => console.error("Error sending confirmation email from webhook:", err));

      // Notify admin
      emailService.sendOrderNotificationToAdmin(
        existingTransaction.name || "User",
        transaction.id,
        transaction.authorization_code,
        existingTransaction.amount,
        existingTransaction.currency
      ).catch(err => console.error("Error sending admin notification from webhook:", err));
    }

    res.status(HttpStatusCode.Ok).send({ message: "Webhook processed successfully" });
    return;
  } catch (error: any) {
    console.error("[PaymentController] Error processing Paymentez webhook:", error);
    next(error);
  }
}

