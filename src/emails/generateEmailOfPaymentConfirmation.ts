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
          <h1>Confirmación de Pago</h1>
        </div>
        <div class="content">
          <p>Hola <strong>${userName}</strong>,</p>
          <p>Tu pago ha sido procesado exitosamente. Aquí tienes los detalles de tu transacción:</p>
          
          <div class="detail-row">
            <span class="label">ID de Transacción:</span>
            <span>${transactionId}</span>
          </div>
          <div class="detail-row">
            <span class="label">Código de Autorización:</span>
            <span>${authorizationCode}</span>
          </div>
          <div class="detail-row">
            <span class="label">Monto:</span>
            <span>${amount} ${currency}</span>
          </div>
          <div class="detail-row">
            <span class="label">Fecha:</span>
            <span>${date}</span>
          </div>

          <p>¡Gracias por tu compra!</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} 4rpianobar. Todos los derechos reservados.</p>
          <p><a href="https://4rpianobar.com/">Visita nuestro sitio web</a></p>
        </div>
      </div>
    </body>
  </html>
  `;
};
