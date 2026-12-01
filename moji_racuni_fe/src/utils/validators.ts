export const validateReceiptLink = (receiptLink: string) => {
  const trimmedValue = receiptLink.trim();

  if (trimmedValue === "") {
    return "Polje za unos računa ne sme biti prazno!";
  }

  if (!trimmedValue.startsWith("https://suf.purs.gov.rs/")) {
    return "Uneti link nije validan!";
  }

  return "";
};
