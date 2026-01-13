export function generateEmailOfVerificationCode(name: string, code: string, expirationTime: string): string {
  return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            .container { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 12px; }
            .header { background-color: #000; color: #fff; padding: 20px; text-align: center; border-radius: 12px 12px 0 0; }
            .content { padding: 30px; line-height: 1.6; color: #333; }
            .code-box { background-color: #f4f4f4; padding: 20px; text-align: center; font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #000; margin: 20px 0; border-radius: 8px; border: 1px dashed #000; }
            .footer { text-align: center; color: #777; font-size: 12px; margin-top: 30px; }
            .warning { color: #d9534f; font-weight: bold; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>4R Pianobar</h1>
            </div>
            <div class="content">
                <p>Hello, <strong>${name}</strong>,</p>
                <p>You have requested a payment transaction on our platform. To ensure the security of your account, please enter the following verification code:</p>
                <div class="code-box">${code}</div>
                <p class="warning">This code is valid for ${expirationTime}.</p>
                <p>If you did not request this code, please ignore this email or contact support if you suspect any unauthorized access.</p>
            </div>
            <div class="footer">
                <p>&copy; 2026 4R Pianobar. All rights reserved.</p>
            </div>
        </div>
    </body>
    </html>
    `;
}
