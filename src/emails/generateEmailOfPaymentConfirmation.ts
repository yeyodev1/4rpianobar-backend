export const generateEmailOfPaymentConfirmation = (
  userName: string,
  transactionId: string,
  authorizationCode: string,
  amount: number,
  currency: string,
  date: string
) => {
  return `
  <!DOCTYPE html>
  <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 5px; }
        .header { background-color: #000; color: #fff; padding: 10px; text-align: center; border-radius: 5px 5px 0 0; }
        .content { padding: 20px; }
        .footer { text-align: center; font-size: 12px; color: #777; margin-top: 20px; }
        .detail-row { display: flex; justify-content: space-between; margin-bottom: 10px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
        .label { font-weight: bold; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Payment Confirmation</h1>
        </div>
        <div class="content">
          <p>Hello <strong>${userName}</strong>,</p>
          <p>Your payment has been successfully processed. Here are the details of your transaction:</p>
          
          <div class="detail-row">
            <span class="label">Transaction ID:</span>
            <span>${transactionId}</span>
          </div>
          <div class="detail-row">
            <span class="label">Authorization Code:</span>
            <span>${authorizationCode}</span>
          </div>
          <div class="detail-row">
            <span class="label">Amount:</span>
            <span>${amount} ${currency}</span>
          </div>
          <div class="detail-row">
            <span class="label">Date:</span>
            <span>${date}</span>
          </div>

          <p>Thank you for your purchase!</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} 4rpianobar. All rights reserved.</p>
          <p><a href="https://4rpianobar.com/">Visit our website</a></p>
        </div>
      </div>
    </body>
  </html>
  `;
};
