// Money on the customer shop: one format, set from fixtures/shop-copy.json (money.symbol, money.symbolAfter and money.decimalComma).
// The shop's loader calls setShopMoney before any screen draws, so every price reads the same format. The default is the app's
// currency, SAR, with a point decimal: "SAR 4.50".
let format = {symbol: 'SAR', decimalComma: false, symbolAfter: false};

export function setShopMoney(cfg) {
  format = {symbol: String(cfg.symbol), decimalComma: cfg.decimalComma === true, symbolAfter: cfg.symbolAfter === true};
}

export const money = n => {
  const text = Number(n).toFixed(2);
  const figures = format.decimalComma ? text.replace('.', ',') : text;
  // A no-break space between the symbol and the figures keeps the price on one line, in either position.
  return format.symbolAfter ? `${figures} ${format.symbol}` : `${format.symbol} ${figures}`;
};
