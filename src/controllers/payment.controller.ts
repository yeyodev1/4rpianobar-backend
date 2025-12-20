import type { Request, Response, NextFunction } from "express";
import { models } from "../models";
import { NuveiService } from "../services/nuvei.service";
import { EmailService } from "../services/email.service";

const nuveiService = new NuveiService();
const emailService = new EmailService();

export async function initPayment(req: Request, res: Response, next: NextFunction) {
  try {
    const { amount, clientEmail, clientName, currency = "USD", metadata } = req.body;
    const userId = req.body.userId || "guest"; // Should be from Auth middleware normally

    if (!amount || !clientEmail) {
       res.status(400).send({ message: "Missing required fields: amount, clientEmail" });
       return;
    }

    // Create pending transaction
    // Nuvei usually expects a string reference.
    const devReference = `PENDING-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    
    const newTransaction = new models.transactions({
      nuvei_transaction_id: devReference, // Temporary until Nuvei gives real ID
      userId: userId,
      email: clientEmail,
      amount,
      currency,
      name: clientName,
      status: "pending",
      description: metadata?.description || "Purchase",
      payment_date: new Date()
    });

    await newTransaction.save();

    res.status(200).send({
      message: "Payment initialized",
      reference: newTransaction.nuvei_transaction_id,
      transaction: newTransaction,
      nuveiConfig: {
          appCode: process.env.NUVEI_APP_CODE_CLIENT,
          appKey: process.env.NUVEI_APP_KEY_CLIENT,
          env: process.env.NUVEI_ENV
      }
    });
  } catch (error) {
    console.error("Error initializing payment:", error);
    res.status(500).send({ message: "Internal Server Error" });
  }
}

export async function debitWithToken(req: Request, res: Response, next: NextFunction) {
  try {
    console.log("👉 Starting debitWithToken...");
    console.log("📦 Request Body:", JSON.stringify(req.body, null, 2));

    const { token, amount, clientEmail, userId, description, sessionId } = req.body;

    if (!token || !amount || !clientEmail || !userId) {
       console.warn("⚠️ Missing required fields:", { token: !!token, amount, clientEmail, userId });
       res.status(400).send({ message: "Missing fields" });
       return;
    }

    console.log("💳 Calling NuveiService.debitWithToken...");
    const result = await nuveiService.debitWithToken(
      { id: userId, email: clientEmail },
      token,
      amount,
      description || "Purchase",
      sessionId
    );
    console.log("✅ Nuvei Response:", JSON.stringify(result, null, 2));

    // Save success
    console.log("💾 Saving transaction to DB...");
    const transaction = new models.transactions({
      nuvei_transaction_id: result.transaction.id,
      status: result.transaction.status,
      status_detail: result.transaction.status_detail,
      amount: result.transaction.amount,
      currency: result.transaction.currency || "USD",
      email: clientEmail,
      userId: userId,
      name: "Customer", // Should be passed
      authorization_code: result.transaction.authorization_code,
      card_token: token, // Masked or token
      payment_date: new Date()
    });

    await transaction.save();
    console.log("💾 Transaction saved:", transaction.nuvei_transaction_id);

    // Check success
    if (result.transaction.status === "success" && String(result.transaction.status_detail) === "3") {
      console.log("📧 Sending payment confirmation email...");
      try {
          await emailService.sendPaymentConfirmation(
              clientEmail,
              "Customer",
              transaction.nuvei_transaction_id,
              transaction.authorization_code || "N/A",
              transaction.amount,
              transaction.currency || "USD"
          );
          console.log("📧 Email sent successfully.");
      } catch (emailError) {
          console.error("❌ Failed to send email:", emailError);
      }
    }

    res.status(200).send({
      message: "Payment processed",
      data: result
    });

  } catch (error: any) {
    console.error("❌ Debit error (Full):", error);
    console.error("❌ Debit error (Message):", error.message);
    if (error.response) {
        console.error("❌ Debit error (Response Data):", JSON.stringify(error.response.data, null, 2));
    }
    
    // Attempt to extract meaningful message
    let errorMessage = "Payment Failed";
    if (error.message) errorMessage = error.message;
    // If the service threw an error with a JSON string (as we implemented), it might be parsable
    try {
      const parsed = JSON.parse(error.message.replace("Payment failed: ", ""));
      if (parsed.description) errorMessage = parsed.description;
    } catch (e) {}

    res.status(500).send({ 
        message: errorMessage, 
        error: error.response?.data || error.message || error 
    });
  }
}

export async function webhook(req: Request, res: Response, next: NextFunction) {
  try {
    const { transaction } = req.body;
    
    if (!transaction || !transaction.id) {
       res.status(400).send({ message: "Invalid payload" });
       return;
    }

    console.log("Webhook received for transaction:", transaction.id);

    let dbTransaction = await models.transactions.findOne({ nuvei_transaction_id: transaction.id });
    
    if (!dbTransaction && transaction.dev_reference) {
        try {
           // If dev_reference was stored as nuvei_transaction_id for pending
           dbTransaction = await models.transactions.findOne({ nuvei_transaction_id: transaction.dev_reference });
        } catch (e) { }
    }

    if (!dbTransaction) {
        // Create if not exists (safety)
        dbTransaction = new models.transactions({
            nuvei_transaction_id: transaction.id,
            email: transaction.email || "unknown@email.com",
            userId: transaction.user_id || "unknown",
            amount: transaction.amount,
            status: transaction.status,
            payment_date: new Date()
        });
    }

    // Update status
    dbTransaction.nuvei_transaction_id = transaction.id;
    dbTransaction.status = transaction.status;
    dbTransaction.status_detail = transaction.status_detail;
    dbTransaction.authorization_code = transaction.authorization_code;
    // dbTransaction.card_token = ...

    await dbTransaction.save();

    if (transaction.status === "success" && String(transaction.status_detail) === "3") {
         try {
          await emailService.sendPaymentConfirmation(
              dbTransaction.email,
              dbTransaction.name || "Customer",
              dbTransaction.nuvei_transaction_id,
              dbTransaction.authorization_code || "N/A",
              dbTransaction.amount,
              dbTransaction.currency || "USD"
          );
         } catch (emailErr) {
             console.error("Failed to send email in webhook:", emailErr);
         }
    }

    res.status(200).send({ message: "Webhook received" });

  } catch (error) {
    console.error("Webhook error:", error);
    res.status(500).send({ message: "Server Error" });
  }
}

export async function refund(req: Request, res: Response, next: NextFunction) {
    try {
        const { transactionId, amount } = req.body;
        if (!transactionId) {
             res.status(400).send({ message: "Missing transactionId" });
             return;
        }

        const result = await nuveiService.refund(transactionId, amount);

        // Update DB
        const tx = await models.transactions.findOne({ nuvei_transaction_id: transactionId });
        if (tx) {
            tx.status = "refunded";
            tx.refunds = tx.refunds || [];
            tx.refunds.push({
                amount: amount || tx.amount,
                status: result.status,
                date: new Date(),
                response: result
            });
            await tx.save();
        }

        res.status(200).send({
            message: "Refund processed",
            data: result
        });
    } catch (error: any) {
        console.error("Refund error:", error);
        res.status(500).send({ message: error.message || "Refund failed" });
    }
}

export async function createLinkToPay(req: Request, res: Response, next: NextFunction) {
   try {
     const { amount, clientEmail, clientName, clientPhone, clientUserId, description } = req.body;
     
     if (!amount || !clientEmail || !clientName) {
        res.status(400).send({ message: "Missing fields" });
        return;
     }

     const devReference = `LINK-${Date.now()}`;

     const transaction = new models.transactions({
       nuvei_transaction_id: devReference,
       amount,
       email: clientEmail,
       name: clientName,
       userId: clientUserId || clientEmail,
       status: "pending",
       payment_date: new Date(),
       description: description
     });
     await transaction.save();

     const result = await nuveiService.createLinkToPay(
       { 
         id: clientUserId || clientEmail, 
         email: clientEmail, 
         name: clientName, 
         phone: clientPhone || "0999999999" 
       },
       { 
         amount, 
         description: description || "Payment", 
         dev_reference: devReference 
       }
     );

     res.status(200).send({
       message: "Link created",
       data: result
     });

   } catch (error: any) {
     console.error("LinkToPay error:", error);
     res.status(500).send({ message: error.message || "Failed to create link" });
   }
 }

 export async function verify(req: Request, res: Response, next: NextFunction) {
   try {
     const { transactionId, type, value } = req.body;
     if (!transactionId || !type || !value) {
        res.status(400).send({ message: "Missing fields: transactionId, type, value" });
        return;
     }

     const result = await nuveiService.verifyTransaction(transactionId, type, value);
     
     if (result.status === "success") {
         const tx = await models.transactions.findOne({ nuvei_transaction_id: transactionId });
         if (tx) {
             tx.status = "success";
             tx.status_detail = 3;
             await tx.save();
         }
     }

     res.status(200).send({
       message: "Verification processed",
       data: result
     });
   } catch (error: any) {
     console.error("Verify error:", error);
     res.status(500).send({ message: error.message || "Verification failed" });
   }
 }
