export function generateEmailOfRefundConfirmation(
    name: string,
    transactionId: string,
    amount: number,
    currency: string,
    date: string
): string {
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <style>
            .container { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 12px; }
            .header { background-color: #d9534f; color: #fff; padding: 20px; text-align: center; border-radius: 12px 12px 0 0; }
            .content { padding: 30px; line-height: 1.6; color: #333; }
            .details { background-color: #f9f9f9; padding: 20px; border-radius: 8px; margin: 20px 0; border: 1px solid #eee; }
            .footer { text-align: center; color: #777; font-size: 12px; margin-top: 30px; }
            .amount { font-size: 24px; font-weight: bold; color: #d9534f; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>Reembolso Procesado</h1>
            </div>
            <div class="content">
                <p>Hola, <strong>${name}</strong>,</p>
                <p>Este correo es para confirmar que se ha procesado exitosamente un reembolso por tu reciente transacción en 4R Pianobar.</p>
                
                <div class="details">
                    <p><strong>ID de Transacción:</strong> ${transactionId}</p>
                    <p><strong>Monto reembolsado:</strong> <span class="amount">${currency} ${amount.toFixed(2)}</span></p>
                    <p><strong>Fecha:</strong> ${date}</p>
                </div>
                
                <p>Los fondos deberían aparecer en tu cuenta dependiendo de los tiempos de procesamiento de tu banco (usualmente de 5 a 10 días hábiles).</p>
                <p>Si tienes alguna pregunta, no dudes en contactarnos.</p>
            </div>
            <div class="footer">
                <p>&copy; 2026 4R Pianobar. Todos los derechos reservados.</p>
            </div>
        </div>
    </body>
    </html>
    `;
}

