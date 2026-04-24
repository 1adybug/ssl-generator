import { defineConfig } from "@rsbuild/core"
import { pluginBabel } from "@rsbuild/plugin-babel"
import { pluginReact } from "@rsbuild/plugin-react"
import { pluginSvgr } from "@rsbuild/plugin-svgr"

export default defineConfig({
    source: {
        entry: {
            index: "./index.tsx",
        },
    },
    html: {
        title: "自签 HTTPS 证书生成器",
        meta: {
            description: "纯前端本地生成自签 HTTPS 证书，支持 RSA 密钥与 SAN 域名/IP 配置。",
        },
        favicon: "./public/favicon.svg",
        mountId: "root",
    },
    plugins: [
        pluginReact(),
        pluginBabel({
            include: /\.(?:jsx|tsx)$/,
            babelLoaderOptions(config) {
                config.plugins ??= []
                config.plugins?.unshift("babel-plugin-react-compiler")
            },
        }),
        pluginSvgr(),
    ],
    server: {
        port: 5173,
    },
    output: {
        polyfill: "entry",
    },
})
