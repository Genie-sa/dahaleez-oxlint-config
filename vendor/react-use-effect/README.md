# eslint-plugin-react-you-might-not-need-an-effect

Vendored verbatim at **1.0.2**, MIT, from
https://github.com/NickvanDyke/eslint-plugin-react-you-might-not-need-an-effect

`index.mjs` is its published `dist/index.mjs` with the config presets and
their `globals` import removed, so the file imports nothing. `LICENSE` is its
own.

## Where this copy came from

Taken unchanged from ashStack (`packages/lint/vendor/react-effect/`, MIT,
Ali Alshehri) at commit `1a747323a529f687e08956c5c77f243bfbd5c101`, which did
the preset stripping. dahaleez registers it in `react()` as the oxlint JS
plugin `@dahaleez/use-effect`, with all nine rules on.

## Why it is vendored

The npm package declares `eslint` as a non-optional peer, so depending on it
installs the whole ESLint tree (about 12 MB across 60 packages) into every
consumer, although its code never imports eslint: oxlint loads it through its
own plugin bridge.

## Updating

    npm pack eslint-plugin-react-you-might-not-need-an-effect@<version>
    tar xzf eslint-plugin-*.tgz

Copy `package/dist/index.mjs` here, delete the `configs` presets and the
`globals` import they need, check the file imports nothing, and update the
version above. `test/entries/react.test.ts` fails if the plugin stops loading
under the `@dahaleez/use-effect` name.
