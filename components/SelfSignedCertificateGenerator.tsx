import { ChangeEvent, CSSProperties, FC, ReactNode, SyntheticEvent, useEffect, useMemo, useRef, useState } from "react"

import {
    IconAlertCircle,
    IconCircleCheckFilled,
    IconCopy,
    IconDownload,
    IconFileCertificate,
    IconFileText,
    IconInfoCircle,
    IconKey,
    IconSettings2,
    IconShieldCheck,
} from "@tabler/icons-react"
import { Tooltip as AntTooltip } from "antd"
import dayjs from "dayjs"

import {
    type CertificateGeneratorInput,
    type CertificateKeySize,
    type GeneratedCertificateBundle,
    type GeneratedCertificateFile,
    type GeneratedCertificateFileId,
    downloadPemFile,
    generateSelfSignedCertificate,
} from "../utils/certificate"

interface FormState {
    commonName: string
    subjectAltNameInput: string
    validDays: string
    keySize: `${CertificateKeySize}`
    organizationName: string
    organizationalUnitName: string
    countryName: string
    stateOrProvinceName: string
    localityName: string
}

interface TabMeta {
    label: string
    title: string
    downloadLabel: string
}

interface FieldLabelProps {
    label: string
    description: ReactNode
    required?: boolean
}

type ResultTab = "summary" | GeneratedCertificateFileId

const DEFAULT_VALIDITY_YEARS = 30
const DEFAULT_VALIDITY_BASE = dayjs()
const DEFAULT_VALIDITY_DAYS = DEFAULT_VALIDITY_BASE.add(DEFAULT_VALIDITY_YEARS, "year").diff(DEFAULT_VALIDITY_BASE, "day")

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
})

const SAN_PLACEHOLDER = [
    "example.com",
    "*.example.com",
    "api.example.com",
    "localhost",
    "192.168.1.10",
    "2001:db8::10",
    "https://demo.example.com:8443/path",
].join("\n")

const TAB_META: Record<GeneratedCertificateFileId, TabMeta> = {
    certificate: {
        label: "cert.pem",
        title: "公钥证书内容",
        downloadLabel: "下载 cert.pem",
    },
    privateKey: {
        label: "privkey.pem",
        title: "RSA 格式私钥内容（请妥善保管）",
        downloadLabel: "下载 privkey.pem",
    },
    fullchain: {
        label: "fullchain.pem",
        title: "包含证书链的完整文件",
        downloadLabel: "下载 fullchain.pem",
    },
}

const INITIAL_FORM_STATE: FormState = {
    commonName: "",
    subjectAltNameInput: "",
    validDays: `${DEFAULT_VALIDITY_DAYS}`,
    keySize: "2048",
    organizationName: "",
    organizationalUnitName: "",
    countryName: "",
    stateOrProvinceName: "",
    localityName: "",
}

const inputClasses =
    "w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm text-slate-800 transition-all placeholder:text-slate-400 hover:bg-slate-50 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-indigo-100"

const labelClasses = "mb-1.5 flex items-center gap-1.5 text-sm font-medium text-slate-700"
const summaryLabelClasses = "mb-1 block text-[11px] font-medium text-slate-500"
const summaryValueClasses = "block text-sm font-semibold text-slate-900"

const FieldLabel: FC<FieldLabelProps> = ({ label, description, required }) => (
    <label className={labelClasses}>
        <span>{label}</span>
        {required ? <span className="text-rose-500">*</span> : null}
        <AntTooltip
            placement="topLeft"
            classNames={{ root: "field-help-tooltip" }}
            title={<div className="max-w-[280px] text-xs leading-5">{description}</div>}
        >
            <span className="inline-flex items-center">
                <IconInfoCircle size={14} className="cursor-help text-slate-400 transition-colors hover:text-indigo-500" />
            </span>
        </AntTooltip>
    </label>
)

const formatDateTime = (value: string): string => DATE_TIME_FORMATTER.format(new Date(value))

const buildGeneratorInput = (formData: FormState): CertificateGeneratorInput => ({
    commonName: formData.commonName,
    subjectAltNameInput: formData.subjectAltNameInput,
    organizationName: formData.organizationName,
    organizationalUnitName: formData.organizationalUnitName,
    countryName: formData.countryName,
    stateOrProvinceName: formData.stateOrProvinceName,
    localityName: formData.localityName,
    validDays: Number(formData.validDays),
    keySize: Number(formData.keySize) as CertificateKeySize,
})

const SelfSignedCertificateGenerator: FC = () => {
    const [formData, setFormData] = useState<FormState>(INITIAL_FORM_STATE)
    const [result, setResult] = useState<GeneratedCertificateBundle | null>(null)
    const [activeTab, setActiveTab] = useState<ResultTab>("summary")
    const [isGenerating, setIsGenerating] = useState(false)
    const [error, setError] = useState("")
    const [copiedStates, setCopiedStates] = useState<Partial<Record<GeneratedCertificateFileId, boolean>>>({})
    const [leftCardHeight, setLeftCardHeight] = useState<number | null>(null)
    const leftCardRef = useRef<HTMLDivElement | null>(null)

    const activeFile = useMemo(() => (activeTab === "summary" ? null : (result?.files.find(file => file.id === activeTab) ?? null)), [activeTab, result])

    useEffect(() => {
        const cardElement = leftCardRef.current

        if (!cardElement || typeof ResizeObserver === "undefined") return

        const syncLeftCardHeight = (): void => {
            const nextHeight = Math.ceil(cardElement.getBoundingClientRect().height)
            setLeftCardHeight(previous => (previous === nextHeight ? previous : nextHeight))
        }

        syncLeftCardHeight()

        const observer = new ResizeObserver(() => {
            syncLeftCardHeight()
        })

        observer.observe(cardElement)

        return () => {
            observer.disconnect()
        }
    }, [])

    const handleChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>): void => {
        const { name, value } = event.target
        setFormData(previous => ({ ...previous, [name]: value }))
    }

    const handleReset = (): void => {
        setFormData(INITIAL_FORM_STATE)
        setResult(null)
        setError("")
        setActiveTab("summary")
        setCopiedStates({})
    }

    const handleGenerate = async (event: SyntheticEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault()
        setError("")

        const trimmedCountry = formData.countryName.trim()

        if (trimmedCountry && !/^[a-z]{2}$/i.test(trimmedCountry)) {
            setError("国家/地区代码需为两位字母，例如 CN、US。")
            return
        }

        const validDays = Number(formData.validDays)

        if (!Number.isInteger(validDays) || validDays < 1 || validDays > DEFAULT_VALIDITY_DAYS) {
            setError(`有效期需填写 1 到 ${DEFAULT_VALIDITY_DAYS} 之间的整数。`)
            return
        }

        setIsGenerating(true)

        try {
            const nextResult = await generateSelfSignedCertificate(buildGeneratorInput(formData))
            setResult(nextResult)
            setActiveTab("summary")
            setCopiedStates({})
        } catch (generationError) {
            const messageText = generationError instanceof Error ? generationError.message : "生成证书时发生未知错误。"
            setError(messageText)
        } finally {
            setIsGenerating(false)
        }
    }

    const setCopied = (fileId: GeneratedCertificateFileId): void => {
        setCopiedStates(previous => ({ ...previous, [fileId]: true }))

        globalThis.setTimeout(() => {
            setCopiedStates(previous => ({ ...previous, [fileId]: false }))
        }, 2000)
    }

    const handleCopy = async (file: GeneratedCertificateFile): Promise<void> => {
        try {
            await navigator.clipboard.writeText(file.content)
            setCopied(file.id)
        } catch {
            setError("复制失败，请确认当前页面具备剪贴板权限。")
        }
    }

    const handleDownloadAll = (): void => {
        if (!result) return

        for (const file of result.files) downloadPemFile(file)
    }

    const generatingText = formData.keySize === "4096" ? "生成中（4096 位可能较慢）..." : "正在生成自签证书..."
    const layoutStyle = leftCardHeight === null ? undefined : ({ "--left-card-height": `${leftCardHeight}px` } as CSSProperties)

    return (
        <div className="min-h-screen bg-[#f8fafc] selection:bg-indigo-100 selection:text-indigo-900">
            <div className="sticky top-0 z-50 shrink-0 border-b border-slate-200 bg-white/95 shadow-sm shadow-slate-200/50 backdrop-blur">
                <div className="mx-auto flex max-w-7xl flex-col gap-4 px-6 py-5 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-start gap-3">
                        <div className="rounded-2xl bg-indigo-50 p-2.5 text-indigo-600 ring-1 ring-indigo-100/60">
                            <IconShieldCheck size={26} strokeWidth={2} />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold tracking-tight text-slate-900">自签 HTTPS 证书生成器</h1>
                            <p className="mt-0.5 max-w-2xl text-sm leading-relaxed text-slate-500">
                                <span className="text-amber-600">注意：自签证书需导入客户端信任链以消除风险提示。</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200/60">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            纯前端本地生成
                        </span>
                        <span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200/60">
                            RSA + SAN 支持
                        </span>
                        <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-200/60">标准 PEM 格式</span>
                    </div>
                </div>
            </div>

            <div className="mx-auto w-full max-w-7xl px-6 py-6 lg:py-5">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-8" style={layoutStyle}>
                    <section className="flex lg:self-start">
                        <div
                            ref={leftCardRef}
                            className="flex h-full w-full min-w-0 flex-1 flex-col rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgb(15,23,42,0.05)] lg:p-7"
                        >
                            <div className="mb-6 flex items-center gap-2.5">
                                <IconSettings2 className="text-indigo-600" size={24} />
                                <h2 className="text-lg font-bold text-slate-900">证书参数</h2>
                                <span className="ml-auto rounded-md bg-slate-50 px-2 py-1 text-xs text-slate-400">通用名称自动加入 SAN</span>
                            </div>

                            {error ? (
                                <div className="mb-6 flex items-start gap-3 rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700">
                                    <IconAlertCircle size={18} className="mt-0.5 shrink-0" />
                                    <p>{error}</p>
                                </div>
                            ) : null}

                            <form onSubmit={handleGenerate} className="flex flex-1 flex-col">
                                <div className="space-y-4 px-2 py-1">
                                    <div>
                                        <FieldLabel label="通用名称（CN）" required description="通用名称，通常是证书的主域名或主机 IP。必填。" />
                                        <input
                                            type="text"
                                            name="commonName"
                                            required
                                            value={formData.commonName}
                                            onChange={handleChange}
                                            className={inputClasses}
                                            placeholder="例如：example.com"
                                        />
                                    </div>

                                    <div>
                                        <FieldLabel
                                            label="可用域名 / IP 列表（SAN）"
                                            description="证书可用的备用域名或 IP 列表。一行一个。支持域名、通配符域名、localhost、单个 IPv4、单个 IPv6 和 URL；不支持网段或 CIDR。"
                                        />
                                        <textarea
                                            name="subjectAltNameInput"
                                            rows={7}
                                            value={formData.subjectAltNameInput}
                                            onChange={handleChange}
                                            className={`${inputClasses} resize-none font-mono text-[13px]`}
                                            placeholder={SAN_PLACEHOLDER}
                                        />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <FieldLabel
                                                label="有效期（天）"
                                                required
                                                description={`证书有效时长，默认 ${DEFAULT_VALIDITY_YEARS} 年，按当前日期精确换算为 ${DEFAULT_VALIDITY_DAYS} 天。`}
                                            />
                                            <input
                                                type="number"
                                                name="validDays"
                                                required
                                                min="1"
                                                max={`${DEFAULT_VALIDITY_DAYS}`}
                                                value={formData.validDays}
                                                onChange={handleChange}
                                                className={inputClasses}
                                            />
                                        </div>

                                        <div>
                                            <FieldLabel label="RSA 位数" required description="RSA 密钥长度。位数越高通常越安全，但生成与握手开销也会增加。" />
                                            <select name="keySize" required value={formData.keySize} onChange={handleChange} className={inputClasses}>
                                                <option value="2048">2048 bit</option>
                                                <option value="3072">3072 bit</option>
                                                <option value="4096">4096 bit</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div className="pb-1 pt-1">
                                        <div className="h-px bg-slate-100" />
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <FieldLabel label="组织名（O）" description="Organization Name，例如公司、团队或项目名称。可选。" />
                                            <input
                                                type="text"
                                                name="organizationName"
                                                value={formData.organizationName}
                                                onChange={handleChange}
                                                className={inputClasses}
                                                placeholder="My Company"
                                            />
                                        </div>

                                        <div>
                                            <FieldLabel label="部门（OU）" description="Organizational Unit，例如 IT、Infra 或 DevOps。可选。" />
                                            <input
                                                type="text"
                                                name="organizationalUnitName"
                                                value={formData.organizationalUnitName}
                                                onChange={handleChange}
                                                className={inputClasses}
                                                placeholder="IT Dept"
                                            />
                                        </div>

                                        <div>
                                            <FieldLabel label="国家代码（C）" description="两位字母国家或地区代码，例如 CN、US、SG。可选。" />
                                            <input
                                                type="text"
                                                name="countryName"
                                                maxLength={2}
                                                value={formData.countryName}
                                                onChange={handleChange}
                                                className={inputClasses}
                                                placeholder="CN"
                                            />
                                        </div>

                                        <div>
                                            <FieldLabel label="省 / 州（ST）" description="State or Province Name。可选。" />
                                            <input
                                                type="text"
                                                name="stateOrProvinceName"
                                                value={formData.stateOrProvinceName}
                                                onChange={handleChange}
                                                className={inputClasses}
                                                placeholder="Beijing"
                                            />
                                        </div>

                                        <div className="col-span-2">
                                            <FieldLabel label="城市（L）" description="Locality Name，通常填写城市或地区名称。可选。" />
                                            <input
                                                type="text"
                                                name="localityName"
                                                value={formData.localityName}
                                                onChange={handleChange}
                                                className={inputClasses}
                                                placeholder="Chaoyang"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-4 border-t border-slate-100 pt-4">
                                    <button
                                        type="submit"
                                        disabled={isGenerating}
                                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 font-medium text-white shadow-lg shadow-indigo-200 transition-all hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:opacity-70"
                                    >
                                        {isGenerating ? (
                                            <>
                                                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                                                <span>{generatingText}</span>
                                            </>
                                        ) : (
                                            <>
                                                <IconKey size={18} />
                                                <span>生成自签证书</span>
                                            </>
                                        )}
                                    </button>

                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        disabled={isGenerating}
                                        className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-medium text-slate-600 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-slate-100 disabled:cursor-not-allowed disabled:opacity-70"
                                    >
                                        重置
                                    </button>
                                </div>
                            </form>
                        </div>
                    </section>

                    <section className="flex lg:h-[var(--left-card-height)] lg:max-h-[var(--left-card-height)] lg:self-start">
                        <div className="relative flex h-full w-full min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-slate-100 bg-white shadow-[0_8px_30px_rgb(15,23,42,0.05)]">
                            <div className="shrink-0 rounded-t-[28px] border-b border-slate-100 bg-slate-50/60 p-6 lg:p-7">
                                <div className="flex flex-wrap items-start justify-between gap-4">
                                    <div>
                                        <h2 className="flex items-center gap-2.5 text-xl font-bold text-slate-900">
                                            <IconFileCertificate className="text-indigo-500" size={24} />
                                            PEM 下载与预览
                                        </h2>
                                        <p className="mt-2 text-sm leading-relaxed text-slate-500">
                                            生成后可直接复制证书内容。
                                            <br />
                                            也可以下载 PEM 文件以备配置服务器使用。
                                        </p>
                                    </div>

                                    {result ? (
                                        <button
                                            type="button"
                                            onClick={handleDownloadAll}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                                        >
                                            <IconDownload size={14} />
                                            下载全部
                                        </button>
                                    ) : null}
                                </div>
                            </div>

                            <div className="flex min-h-0 flex-1 flex-col rounded-b-[28px] bg-white p-6 lg:p-7">
                                {!result && !isGenerating ? (
                                    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-8 text-center">
                                        <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-slate-100 text-slate-300">
                                            <IconFileText size={40} strokeWidth={1.5} />
                                        </div>
                                        <h3 className="mb-2 text-base font-semibold text-slate-800">还没有生成证书</h3>
                                        <p className="max-w-sm text-sm leading-relaxed text-slate-500">
                                            请在左侧填写参数并点击“生成自签证书”，生成成功后这里会展示预览和下载项。
                                        </p>
                                    </div>
                                ) : null}

                                {isGenerating ? (
                                    <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                                        <span className="mb-6 h-16 w-16 animate-spin rounded-full border-4 border-indigo-100 border-t-indigo-500" />
                                        <h3 className="text-base font-semibold text-slate-800">正在本地生成证书密钥对...</h3>
                                        <p className="mt-2 text-sm text-slate-400">高位数 RSA 生成可能需要几秒钟，请勿关闭页面</p>
                                    </div>
                                ) : null}

                                {result && !isGenerating ? (
                                    <div className="flex min-h-0 flex-1 flex-col pr-1">
                                        <div className="mb-4 grid w-full grid-cols-2 rounded-xl border border-slate-200/60 bg-slate-100/80 p-1 sm:grid-cols-4">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setActiveTab("summary")
                                                }}
                                                className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                                                    activeTab === "summary"
                                                        ? "bg-white text-indigo-600 shadow-sm ring-1 ring-slate-900/5"
                                                        : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700"
                                                }`}
                                            >
                                                证书信息
                                            </button>
                                            {Object.entries(TAB_META).map(([fileId, meta]) => (
                                                <button
                                                    key={fileId}
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveTab(fileId as GeneratedCertificateFileId)
                                                    }}
                                                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                                                        activeTab === fileId
                                                            ? "bg-white text-indigo-600 shadow-sm ring-1 ring-slate-900/5"
                                                            : "text-slate-500 hover:bg-slate-200/50 hover:text-slate-700"
                                                    }`}
                                                >
                                                    {meta.label}
                                                </button>
                                            ))}
                                        </div>

                                        {activeTab === "summary" ? (
                                            <>
                                                <div className="mb-6 rounded-2xl border border-indigo-100/60 bg-gradient-to-br from-indigo-50 to-blue-50 p-5">
                                                    <div className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                        <div className="col-span-2 sm:col-span-1">
                                                            <span className={summaryLabelClasses}>通用名称（CN）</span>
                                                            <span className={`${summaryValueClasses} truncate`} title={result.commonName}>
                                                                {result.commonName}
                                                            </span>
                                                        </div>

                                                        <div className="col-span-2 sm:col-span-1">
                                                            <span className={summaryLabelClasses}>RSA 位数</span>
                                                            <span className={summaryValueClasses}>{result.keySize} bit</span>
                                                        </div>

                                                        <div className="col-span-full">
                                                            <span className={summaryLabelClasses}>序列号</span>
                                                            <span className={`${summaryValueClasses} break-all`} title={result.serialNumber}>
                                                                {result.serialNumber}
                                                            </span>
                                                        </div>

                                                        <div className="col-span-2 sm:col-span-1">
                                                            <span className={summaryLabelClasses}>生效时间</span>
                                                            <span className={summaryValueClasses}>{formatDateTime(result.validFrom)}</span>
                                                        </div>

                                                        <div className="col-span-2 sm:col-span-1">
                                                            <span className={summaryLabelClasses}>到期时间</span>
                                                            <span className={summaryValueClasses}>{formatDateTime(result.validTo)}</span>
                                                        </div>

                                                        {result.altNames.length > 0 ? (
                                                            <div className="col-span-full mt-1 border-t border-indigo-100/60 pt-1">
                                                                <span className={summaryLabelClasses}>备用名称（SAN）</span>
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {result.altNames.map(item => (
                                                                        <span
                                                                            key={`${item.kind}-${item.value}`}
                                                                            className="rounded-md border border-indigo-100 bg-white px-2 py-0.5 font-mono text-[11px] text-indigo-700 shadow-sm"
                                                                        >
                                                                            {item.value}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        ) : null}
                                                    </div>
                                                </div>

                                                <div className="flex items-start gap-3 rounded-xl border border-amber-200/60 bg-amber-50 p-4">
                                                    <IconInfoCircle className="mt-0.5 shrink-0 text-amber-500" size={18} />
                                                    <div className="text-sm leading-relaxed text-amber-800">
                                                        <p className="mb-1 font-semibold">文件上传对应建议：</p>
                                                        <ul className="list-disc space-y-0.5 pl-4 marker:text-amber-400">
                                                            <li>
                                                                <strong>cert.pem</strong> 作为证书内容上传
                                                            </li>
                                                            <li>
                                                                <strong>privkey.pem</strong> 作为私钥上传
                                                            </li>
                                                            <li>
                                                                <strong>fullchain.pem</strong> 作为完整链文件（自签场景与 cert 相同）
                                                            </li>
                                                        </ul>
                                                    </div>
                                                </div>
                                            </>
                                        ) : null}

                                        {activeFile ? (
                                            <>
                                                <div className="flex min-h-0 flex-1 flex-col">
                                                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1">
                                                        <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
                                                            <IconFileText size={16} className="text-slate-400" />
                                                            {TAB_META[activeFile.id].title}
                                                        </div>

                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    void handleCopy(activeFile)
                                                                }}
                                                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50"
                                                            >
                                                                {copiedStates[activeFile.id] ? (
                                                                    <>
                                                                        <IconCircleCheckFilled size={14} className="text-emerald-500" />
                                                                        已复制
                                                                    </>
                                                                ) : (
                                                                    <>
                                                                        <IconCopy size={14} />
                                                                        复制
                                                                    </>
                                                                )}
                                                            </button>

                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    downloadPemFile(activeFile)
                                                                }}
                                                                className="inline-flex items-center gap-1.5 rounded-md border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100"
                                                            >
                                                                <IconDownload size={14} />
                                                                {TAB_META[activeFile.id].downloadLabel}
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-800 bg-[#0f172a] shadow-inner">
                                                        <div className="flex items-center justify-between border-b border-slate-800/90 px-4 py-3 text-xs text-slate-400">
                                                            <span className="truncate font-medium text-slate-300">{activeFile.filename}</span>
                                                            <span className="hidden sm:inline">{activeFile.description}</span>
                                                        </div>
                                                        <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all p-5 font-mono text-[13px] leading-relaxed text-emerald-400">
                                                            {activeFile.content}
                                                        </pre>
                                                    </div>
                                                </div>
                                            </>
                                        ) : null}
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    )
}

export default SelfSignedCertificateGenerator
