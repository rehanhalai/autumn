import { cn } from "@/shared/lib/utils"

interface BrandAssetProps {
  className?: string
}

/**
 * Autumn app icon mark that switches automatically between sunlit light
 * and evening dark SVG variants.
 */
export function AutumnIcon({ className }: BrandAssetProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)}>
      <img
        src="/autumn_app_icon_svg/screen.svg"
        alt="Autumn icon"
        className="size-16 rounded-md dark:hidden"
      />
      <img
        src="/autumn_app_icon_dark_svg/screen.svg"
        alt="Autumn icon"
        className="hidden size-16 rounded-md dark:block"
      />
    </span>
  )
}

/**
 * Autumn wordmark logo that switches automatically between light and dark SVG variants.
 */
export function AutumnWordmark({ className }: BrandAssetProps) {
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)}>
      <img
        src="/autumn_logo_wordmark_svg/screen.svg"
        alt="Autumn"
        className="h-14 w-auto rounded-md dark:hidden"
      />
      <img
        src="/autumn_logo_wordmark_dark_svg/screen.svg"
        alt="Autumn"
        className="hidden h-14 w-auto rounded-md dark:block"
      />
    </span>
  )
}
