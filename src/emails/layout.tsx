import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

// Email clients ignore stylesheets, so the design tokens are repeated inline.
const color = {
  bg: "#0D0D0B",
  surface: "#161613",
  line: "#2A2A25",
  text: "#EDE8DF",
  body: "#C9C3B8",
  muted: "#A39E93",
  accent: "#FF5A1F",
};
const font = "Archivo, Helvetica, Arial, sans-serif";

export function EmailLayout({
  preview,
  brand,
  heading,
  children,
}: {
  preview: string;
  brand: string;
  heading: string;
  children: ReactNode;
}) {
  return (
    <Html lang="en">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: color.bg, fontFamily: font, margin: 0 }}>
        <Container style={{ maxWidth: 560, padding: "32px 20px" }}>
          <Text style={{ color: color.text, fontSize: 20, fontWeight: 700 }}>
            {brand}
          </Text>
          <Heading
            as="h1"
            style={{ color: color.text, fontSize: 32, lineHeight: "36px" }}
          >
            {heading}
          </Heading>
          {children}
        </Container>
      </Body>
    </Html>
  );
}

export function EmailText({ children }: { children: ReactNode }) {
  return (
    <Text style={{ color: color.body, fontSize: 16, lineHeight: "26px" }}>
      {children}
    </Text>
  );
}

export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Button
      href={href}
      style={{
        backgroundColor: color.accent,
        borderRadius: 2,
        color: color.bg,
        fontSize: 16,
        fontWeight: 700,
        padding: "16px 24px",
      }}
    >
      {children}
    </Button>
  );
}

export function EmailRows({ rows }: { rows: [term: string, value: string][] }) {
  return (
    <Section
      style={{
        backgroundColor: color.surface,
        border: `1px solid ${color.line}`,
        margin: "24px 0",
        padding: "8px 20px",
      }}
    >
      {rows.map(([term, value]) => (
        <Text
          key={`${term}-${value}`}
          style={{ color: color.text, fontSize: 15, margin: "10px 0" }}
        >
          <span style={{ color: color.muted }}>{term}: </span>
          {value}
        </Text>
      ))}
    </Section>
  );
}
