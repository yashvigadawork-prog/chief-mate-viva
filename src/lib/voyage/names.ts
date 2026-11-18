// Company name -> a key that treats "Maersk Ltd" and "MAERSK" as the same company. No imports: used by the server and by the browser.
export const companyKey = (n: string) => n.toLowerCase().replace(/&/g, 'and').replace(/\b(ltd|limited|group|pvt|private|llc|gmbh|shipmanagement|ship management|maritime|marine|services|co)\b/g, '').replace(/[^a-z0-9]+/g, '');
