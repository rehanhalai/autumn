import { cn } from "@/shared/lib/utils"

interface BrandAssetProps {
  className?: string
  imgClassName?: string
}

/**
 * Autumn leaf-and-page icon mark with a transparent background.
 * Uses theme tokens (`text-primary`, `bg-transparent`) so it works across
 * Light, Dark, Sepia, High Contrast, and all accent presets.
 */
export function AutumnIcon({ className, imgClassName }: BrandAssetProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center justify-center", className)}>
      <svg
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Autumn icon"
        className={cn("size-7 text-primary", imgClassName)}
      >
        <path
          d="M25.5 6.5C16.8 6.5 9.5 11.2 7.5 19.8C7.1 21.5 6.8 23.2 6.5 25.5C8.8 25.2 10.5 24.9 12.2 24.5C20.8 22.5 25.5 15.2 25.5 6.5Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6.5 25.5C11.5 20.5 16 16 21 11"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  )
}

/**
 * Autumn transparent icon + serif wordmark that adapts to every theme and accent.
 */
export function AutumnWordmark({ className, imgClassName }: BrandAssetProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-2", className)}>
      <AutumnIcon imgClassName={imgClassName} />
      <span className="font-serif text-xl font-semibold tracking-tight text-foreground">
        Autumn
      </span>
    </span>
  )
}
