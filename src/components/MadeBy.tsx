import Image from "next/image";

/** "Made by EfhamAI & AbdullahSameer", with the Efham logo standing in for the word "Efham".
 *  The text uses the same dark color as the "efham" letters in the logo. */
export function MadeBy({ before, after, className = "" }: { before: string; after: string; className?: string }) {
  return (
    <p dir="ltr" className={`text-center text-sm font-medium text-[#1e1841] ${className}`}>
      {before}{" "}
      <Image
        src="/efham-logo.webp"
        alt="Efham"
        width={172}
        height={60}
        unoptimized
        className="inline-block h-5 w-auto"
        // the logo's letters sit on the same baseline as the text
        style={{ verticalAlign: "-4px" }}
      />
      {after}
    </p>
  );
}
