import express from "express";
import { processPaymentezPayment, refundPaymentezPayment } from "../controllers/payment.controller";

const router = express.Router();

router.post("/paymentez/charge", processPaymentezPayment);
router.post("/paymentez/refund", refundPaymentezPayment);

export default router;
