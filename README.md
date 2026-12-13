# Grabt apps

A prototype of Grabt's three web apps. All names, orders and money in it are made-up sample data.

| Folder | App |
|---|---|
| `Retailer/` | The store app: sales, orders, products, inventory, delivery, team, finance |
| `Brain/` | Grabt's own dashboard over all stores |
| `Marketplace/` | The customer shop |
| `shared/` | Files used by more than one app: components, styles, sample data, pictures |

## Run it

Needs Python 3, nothing else.

```
python serve.py
```

Then open http://127.0.0.1:8765. Opening the HTML files directly, or serving a single folder, does not work:
`serve.py` joins the folders so the apps find each other and share data.

## Pictures and logos

Prototype only. Store logos and photos belong to their owners and are not cleared for production use;
see the `CREDITS.md` files next to them in `shared/areas/shop/img/`.
