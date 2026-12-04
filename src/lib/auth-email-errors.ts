type EmailSendError = { code?: string | null; message: string };

export function explainEmailSendError(error: EmailSendError) {
  const code = error.code?.toLowerCase() ?? "";
  const message = error.message.toLowerCase();

  if (code === "over_email_send_rate_limit" || message.includes("email rate limit") || message.includes("rate limit exceeded")) {
    return "Supabase has reached this project's email sending limit, so it did not send another email. Wait for the quota to reset or configure custom SMTP in Supabase Auth. You can use the no-login demo meanwhile.";
  }
  if (code === "email_address_not_authorized" || message.includes("email address not authorized")) {
    return "Supabase's default email service only sends to addresses on your organization's team. Configure custom SMTP in Supabase Auth to send to other addresses.";
  }
  return error.message;
}
