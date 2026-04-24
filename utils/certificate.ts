import * as forge from "node-forge"

export type CertificateKeySize = 2048 | 3072 | 4096

export interface CertificateGeneratorInput {
    commonName: string
    subjectAltNameInput?: string
    organizationName?: string
    organizationalUnitName?: string
    countryName?: string
    stateOrProvinceName?: string
    localityName?: string
    validDays: number
    keySize: CertificateKeySize
}

export type GeneratedCertificateFileId = "certificate" | "privateKey" | "fullchain"

export interface GeneratedCertificateFile {
    id: GeneratedCertificateFileId
    label: string
    filename: string
    content: string
    description: string
}

export interface GeneratedCertificateAlternativeName {
    kind: "DNS" | "IP"
    value: string
}

export interface GeneratedCertificateBundle {
    commonName: string
    serialNumber: string
    validFrom: string
    validTo: string
    keySize: CertificateKeySize
    altNames: GeneratedCertificateAlternativeName[]
    files: GeneratedCertificateFile[]
}

interface ForgeAlternativeName {
    type: number
    value?: string
    ip?: string
}

interface ParsedAlternativeName extends GeneratedCertificateAlternativeName {
    forgeValue: ForgeAlternativeName
}

const DOWNLOAD_MIME_TYPE = "application/x-pem-file;charset=utf-8"
const NAME_SPLIT_PATTERN = /[\n,;，；]+/
const DNS_NAME_PATTERN =
    /^(?:\*\.)?(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)$/i

const normalizeNameEntry = (rawValue: string): string => {
    let value = rawValue.trim()

    if (!value) {
        return ""
    }

    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
        try {
            value = new URL(value).hostname
        } catch {
            // Keep the original value and let later validation explain the issue.
        }
    }

    if (value.startsWith("[") && value.includes("]")) {
        value = value.slice(1, value.indexOf("]"))
    }

    if (isIpAddress(value)) {
        return value.toLowerCase()
    }

    if (value.includes("/")) {
        value = value.split("/")[0] ?? value
    }

    const maybePortIndex = value.lastIndexOf(":")
    if (maybePortIndex > -1) {
        const hostPart = value.slice(0, maybePortIndex)
        const portPart = value.slice(maybePortIndex + 1)

        if (hostPart && /^\d+$/.test(portPart) && !isIpAddress(value)) {
            value = hostPart
        }
    }

    return value.toLowerCase()
}

const isIpv4Address = (value: string): boolean => {
    const parts = value.split(".")

    if (parts.length !== 4) {
        return false
    }

    return parts.every(part => {
        if (!/^\d+$/.test(part)) {
            return false
        }

        const numericValue = Number(part)
        return numericValue >= 0 && numericValue <= 255
    })
}

const isIpv6Address = (value: string): boolean => {
    if (!value.includes(":")) {
        return false
    }

    try {
        const normalizedHostname = new URL(`http://[${value}]`).hostname.replace(/^\[|\]$/g, "")
        return normalizedHostname.toLowerCase() === value.toLowerCase()
    } catch {
        return false
    }
}

const isIpAddress = (value: string): boolean => isIpv4Address(value) || isIpv6Address(value)

const isValidDnsName = (value: string): boolean => DNS_NAME_PATTERN.test(value)

const arrayBufferToBinaryString = (buffer: ArrayBuffer): string => {
    const bytes = new Uint8Array(buffer)
    let result = ""

    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        const chunk = bytes.subarray(offset, offset + 0x8000)
        result += String.fromCharCode(...chunk)
    }

    return result
}

const arrayBufferToAsn1 = (buffer: ArrayBuffer): forge.asn1.Asn1 =>
    forge.asn1.fromDer(forge.util.createBuffer(arrayBufferToBinaryString(buffer), "raw"))

const createSerialNumber = (): string => {
    const bytes = new Uint8Array(16)
    globalThis.crypto.getRandomValues(bytes)
    bytes[0] = (bytes[0] & 0x7f) || 0x01

    return Array.from(bytes, item => item.toString(16).padStart(2, "0")).join("")
}

const sanitizeFileStem = (value: string): string => {
    const stem = value
        .replace(/\*/g, "wildcard")
        .replace(/[^a-z0-9._-]+/gi, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")

    return stem || "self-signed"
}

const buildSubject = (
    commonName: string,
    input: CertificateGeneratorInput,
): forge.pki.CertificateField[] => {
    const fields: forge.pki.CertificateField[] = [{ name: "commonName", value: commonName }]

    if (input.organizationName?.trim()) {
        fields.push({ name: "organizationName", value: input.organizationName.trim() })
    }

    if (input.organizationalUnitName?.trim()) {
        fields.push({ name: "organizationalUnitName", value: input.organizationalUnitName.trim() })
    }

    if (input.countryName?.trim()) {
        fields.push({ name: "countryName", value: input.countryName.trim().toUpperCase() })
    }

    if (input.stateOrProvinceName?.trim()) {
        fields.push({ name: "stateOrProvinceName", value: input.stateOrProvinceName.trim() })
    }

    if (input.localityName?.trim()) {
        fields.push({ name: "localityName", value: input.localityName.trim() })
    }

    return fields
}

const buildSubjectAlternativeNames = (
    commonName: string,
    rawAltNames: string | undefined,
): ParsedAlternativeName[] => {
    const entries = [commonName, ...(rawAltNames?.split(NAME_SPLIT_PATTERN) ?? [])]
        .map(normalizeNameEntry)
        .filter(Boolean)

    const normalizedEntries: string[] = []
    const seen = new Set<string>()

    for (const entry of entries) {
        const dedupeKey = entry.toLowerCase()

        if (!seen.has(dedupeKey)) {
            seen.add(dedupeKey)
            normalizedEntries.push(entry)
        }
    }

    const invalidEntries = normalizedEntries.filter(entry => !isIpAddress(entry) && !isValidDnsName(entry))
    if (invalidEntries.length > 0) {
        throw new Error(
            `以下域名或 IP 无法写入证书 SAN：${invalidEntries.join("、")}。请输入域名、通配符域名或 IP。`,
        )
    }

    return normalizedEntries.map(entry =>
        isIpAddress(entry)
            ? { kind: "IP", value: entry, forgeValue: { type: 7, ip: entry } }
            : { kind: "DNS", value: entry, forgeValue: { type: 2, value: entry } },
    )
}

const generateRsaKeyPair = async (keySize: CertificateKeySize): Promise<CryptoKeyPair> => {
    if (!globalThis.crypto?.subtle) {
        throw new Error("当前浏览器不支持 Web Crypto，无法在本地生成自签证书。")
    }

    return globalThis.crypto.subtle.generateKey(
        {
            name: "RSASSA-PKCS1-v1_5",
            hash: "SHA-256",
            modulusLength: keySize,
            publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
        },
        true,
        ["sign", "verify"],
    )
}

export const generateSelfSignedCertificate = async (
    input: CertificateGeneratorInput,
): Promise<GeneratedCertificateBundle> => {
    const commonName = normalizeNameEntry(input.commonName)

    if (!commonName) {
        throw new Error("请先输入域名或 IP。")
    }

    if (!isIpAddress(commonName) && !isValidDnsName(commonName)) {
        throw new Error("Common Name 仅支持域名、通配符域名或 IP。")
    }

    const altNames = buildSubjectAlternativeNames(commonName, input.subjectAltNameInput)
    const keyPair = await generateRsaKeyPair(input.keySize)
    const [publicKeyDer, privateKeyDer] = await Promise.all([
        globalThis.crypto.subtle.exportKey("spki", keyPair.publicKey),
        globalThis.crypto.subtle.exportKey("pkcs8", keyPair.privateKey),
    ])

    const publicKey = forge.pki.publicKeyFromAsn1(arrayBufferToAsn1(publicKeyDer))
    const privateKey = forge.pki.privateKeyFromAsn1(arrayBufferToAsn1(privateKeyDer))
    const certificate = forge.pki.createCertificate()

    certificate.publicKey = publicKey
    certificate.serialNumber = createSerialNumber()
    certificate.validity.notBefore = new Date(Date.now() - 5 * 60 * 1000)
    certificate.validity.notAfter = new Date(certificate.validity.notBefore.getTime())
    certificate.validity.notAfter.setDate(certificate.validity.notAfter.getDate() + input.validDays)

    const subject = buildSubject(commonName, input)

    certificate.setSubject(subject)
    certificate.setIssuer(subject)
    certificate.setExtensions([
        { name: "basicConstraints", cA: false },
        { name: "keyUsage", digitalSignature: true, keyEncipherment: true },
        { name: "extKeyUsage", serverAuth: true },
        { name: "subjectAltName", altNames: altNames.map(item => item.forgeValue) },
        { name: "subjectKeyIdentifier" },
    ])
    certificate.sign(privateKey, forge.md.sha256.create())

    const certificatePem = forge.pki.certificateToPem(certificate)
    const privateKeyPem = forge.pki.privateKeyToPem(privateKey)
    const fileStem = sanitizeFileStem(commonName)

    return {
        commonName,
        serialNumber: certificate.serialNumber.toUpperCase(),
        validFrom: certificate.validity.notBefore.toISOString(),
        validTo: certificate.validity.notAfter.toISOString(),
        keySize: input.keySize,
        altNames: altNames.map(({ kind, value }) => ({ kind, value })),
        files: [
            {
                id: "certificate",
                label: "cert.pem",
                filename: `${fileStem}.cert.pem`,
                content: certificatePem,
                description: "用于证书内容上传。",
            },
            {
                id: "privateKey",
                label: "privkey.pem",
                filename: `${fileStem}.privkey.pem`,
                content: privateKeyPem,
                description: "用于私钥内容上传。",
            },
            {
                id: "fullchain",
                label: "fullchain.pem",
                filename: `${fileStem}.fullchain.pem`,
                content: certificatePem,
                description: "自签名证书没有中间链，所以 fullchain 与 cert 内容相同。",
            },
        ],
    }
}

export const downloadPemFile = (file: GeneratedCertificateFile): void => {
    const blob = new Blob([file.content], { type: DOWNLOAD_MIME_TYPE })
    const downloadUrl = URL.createObjectURL(blob)
    const anchor = document.createElement("a")

    anchor.href = downloadUrl
    anchor.download = file.filename
    anchor.click()

    URL.revokeObjectURL(downloadUrl)
}
