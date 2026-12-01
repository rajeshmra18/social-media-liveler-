import * as Localization from "expo-localization"
import countryNames from "i18n-iso-countries"
import english from "i18n-iso-countries/langs/en.json"
import {
  CountryCode,
  getCountries,
  getCountryCallingCode,
  isValidPhoneNumber,
} from "libphonenumber-js/max"

countryNames.registerLocale(english)

export type { CountryCode }

export interface Country {
  /** ISO 3166-1 alpha-2 code, e.g. "IN". This is what the server stores as country_code. */
  code: CountryCode
  name: string
  /** Calling code with the plus sign, e.g. "+91" */
  dialCode: string
  /** Flag emoji */
  flag: string
}

const FALLBACK_COUNTRY: CountryCode = "IN"

// Some phone regions are not in the ISO list (e.g. "AC"); the device can name those
let deviceNames: Intl.DisplayNames | null = null
try {
  deviceNames = new Intl.DisplayNames(["en"], { type: "region" })
} catch {}

const flagOf = (code: string) =>
  String.fromCodePoint(...code.split("").map((letter) => 0x1f1e6 + letter.charCodeAt(0) - 65))

const nameOf = (code: string) => {
  try {
    return countryNames.getName(code, "en") || deviceNames?.of(code) || code
  } catch {
    return code
  }
}

/** Every country the phone number library knows, sorted by name. */
export const COUNTRIES: Country[] = getCountries()
  .map((code) => ({
    code,
    name: nameOf(code),
    dialCode: `+${getCountryCallingCode(code)}`,
    flag: flagOf(code),
  }))
  .sort((a, b) => a.name.localeCompare(b.name))

export const findCountry = (code: string): Country =>
  COUNTRIES.find((country) => country.code === code) ??
  COUNTRIES.find((country) => country.code === FALLBACK_COUNTRY)!

/** The country of the phone's region setting, so most people never need to change it. */
export const getDefaultCountryCode = (): CountryCode => {
  try {
    const region = Localization.getLocales()[0]?.regionCode
    return COUNTRIES.some((country) => country.code === region)
      ? (region as CountryCode)
      : FALLBACK_COUNTRY
  } catch {
    return FALLBACK_COUNTRY
  }
}

/**
 * Checks a phone number, typed without the country calling code, against the selected country.
 * Returns an error message, or "" when the number is fine.
 */
export const getPhoneError = (national: string, country: CountryCode): string => {
  if (!national) return "can't be blank"
  return isValidPhoneNumber(national, country)
    ? ""
    : "enter a valid phone number for the selected country"
}
