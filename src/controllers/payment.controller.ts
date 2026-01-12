import type { Request, Response, NextFunction } from "express";
import { HttpStatusCode } from "axios";
import { models } from "../models";
import { PaymentezService } from "../services/paymentez.service";

const paymentezService = new PaymentezService();

export async function processPaymentezPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { token, amount, email, userId, description, name } = req.body;

    // Basic validation
    if (!token || !amount || !email || !userId) {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Missing required payment fields: token, amount, email, and userId are required.",
      });
      return;
    }

    // Process charge via service
    const paymentezResponse = await paymentezService.processCharge(token, amount, {
      id: userId,
      email: email,
    });

    if (paymentezResponse.transaction.status === "success") {
      // Save to database
      const newTransaction = await models.transactions.create({
        userId,
        email,
        amount,
        description: description || "Paymentez Payment",
        name: name || "",
        currency: "USD",
        gateway: "paymentez",
        gateway_transaction_id: paymentezResponse.transaction.id,
        authorization_code: paymentezResponse.transaction.authorization_code,
        status: "success",
        status_detail: paymentezResponse.transaction.status_detail,
        payment_date: new Date(paymentezResponse.transaction.payment_date),
        card_token: paymentezResponse.card.token,
      });

      res.status(HttpStatusCode.Ok).send({
        message: "Payment processed successfully.",
        transaction: newTransaction,
      });
      return;
    } else {
      res.status(HttpStatusCode.PaymentRequired).send({
        message: "Payment failed to process.",
        detail: paymentezResponse
      });
      return;
    }
  } catch (error) {
    console.error("[PaymentController] Error processing Paymentez payment:", error);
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
      await models.transactions.findOneAndUpdate(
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
        }
      );

      res.status(HttpStatusCode.Ok).send({
        message: "Refund processed successfully.",
        refund: refundResponse
      });
      return;
    } else {
      res.status(HttpStatusCode.BadRequest).send({
        message: "Refund failed.",
        detail: refundResponse
      });
      return;
    }
  } catch (error) {
    console.error("[PaymentController] Error processing Paymentez refund:", error);
    next(error);
  }
}
