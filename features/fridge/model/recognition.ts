"use client";

import { isApiError } from "@/shared/api/api-error";
import type { AuthRequestHelpers } from "@/shared/api/http-client";
import {
  prepareRecognitionImageUploads,
  putRecognitionImage,
  recognizeProduct,
  type ProductRecognitionDto,
} from "../api/recognition-api";
import {
  LOCAL_CATEGORY_IDS,
  PRODUCT_CATEGORIES,
  type LocalCategoryId,
} from "./categories";
import { toDateInputValue } from "./dates";
import { compressProductPhoto, ProductImageError } from "./product-images";
import type { ProductFormValues } from "./product-schema";
import { createUuid } from "./uuid";

export class RecognitionError extends Error {}

const GENERIC_ERROR = "Не удалось распознать упаковку. Попробуйте ещё раз.";

const PREPARE_ERROR = "Не удалось подготовить снимки. Попробуйте переснять упаковку.";

const CATEGORY_KEYWORDS: ReadonlyArray<{
  id: LocalCategoryId;
  words: readonly string[];
}> = [
  {
    id: "dairy",
    words: [
      "молок",
      "молоч",
      "сыр",
      "творог",
      "кефир",
      "йогурт",
      "сливк",
      "сметан",
      "простокваш",
      "ряженк",
      "айран",
      "кумыс",
      "брынз",
      "моцарелл",
      "пармезан",
      "сливочн",
    ],
  },
  {
    id: "meat-fish",
    words: [
      "мяс",
      "рыб",
      "кури",
      "цыпл",
      "свин",
      "говяд",
      "телят",
      "фарш",
      "колбас",
      "сосиск",
      "сардель",
      "бекон",
      "ветчин",
      "карбонад",
      "окорок",
      "грудинк",
      "шашлык",
      "стейк",
      "икра",
      "морепродукт",
      "кревет",
      "сельд",
      "лосос",
      "тунец",
      "скумбри",
    ],
  },
  {
    id: "ready-meals",
    words: [
      "готов",
      "суп",
      "каш",
      "пицц",
      "паст",
      "лазан",
      "плов",
      "пельмен",
      "вареник",
      "блин",
      "котлет",
      "ролл",
      "сэндвич",
      "бургер",
      "консерв",
      "тушен",
      "салат",
      "запекан",
      "гарнир",
      "омлет",
      "нагетс",
    ],
  },
  {
    id: "produce",
    words: [
      "овощ",
      "фрукт",
      "ягод",
      "яблок",
      "банан",
      "груш",
      "апельсин",
      "мандарин",
      "лимон",
      "картоф",
      "помидор",
      "томат",
      "огурец",
      "огурц",
      "морков",
      "капуст",
      "свекл",
      "редис",
      "лук",
      "чеснок",
      "зелень",
      "петрушк",
      "укроп",
      "авокадо",
      "виноград",
      "персик",
      "абрикос",
      "слив",
      "вишн",
      "черешн",
      "малин",
      "клубник",
      "черник",
      "голубик",
      "арбуз",
      "дын",
      "тыкв",
      "перец",
      "баклажан",
      "кабач",
      "брокколи",
      "шпинат",
      "руккол",
    ],
  },
  {
    id: "drinks",
    words: [
      "напит",
      "сок",
      "вода",
      "воды",
      "минеральн",
      "чай",
      "кофе",
      "лимонад",
      "компот",
      "морс",
      "квас",
      "пиво",
      "вино",
      "сидр",
      "энергетик",
      "кола",
      "спрайт",
      "фант",
      "нектар",
      "смузи",
    ],
  },
];

function normalize(value: string): string {
  return value.trim().toLowerCase().replace(/ё/g, "е");
}

export function mapRecognizedCategory(raw: string): LocalCategoryId | "none" {
  const value = normalize(raw);

  if (!value) {
    return "none";
  }

  for (const category of PRODUCT_CATEGORIES) {
    if (normalize(category.label) === value) {
      return category.id;
    }
  }

  if ((LOCAL_CATEGORY_IDS as readonly string[]).includes(value)) {
    return value as LocalCategoryId;
  }

  for (const { id, words } of CATEGORY_KEYWORDS) {
    if (words.some((word) => value.includes(word))) {
      return id;
    }
  }

  return "none";
}

function buildDateOnly(year: number, month: number, day: number): string | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return toDateInputValue(date);
}

export function parseRecognitionDate(value: string | null | undefined): string | null {
  const trimmed = value?.trim();

  if (!trimmed) {
    return null;
  }

  const dotted = /^(\d{1,2})[./](\d{1,2})[./](\d{2,4})$/.exec(trimmed);

  if (dotted) {
    const year = Number(dotted[3]) + (dotted[3].length === 2 ? 2000 : 0);

    return buildDateOnly(year, Number(dotted[2]), Number(dotted[1]));
  }

  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(trimmed);

  if (iso) {
    return buildDateOnly(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  }

  return null;
}

export function recognitionToFormValues(
  data: ProductRecognitionDto,
): Partial<ProductFormValues> {
  const name = data.name?.trim();
  const expiresAt = parseRecognitionDate(data.expiry_date || data.expiryDate);
  const manufacturedAt = parseRecognitionDate(data.production_date || data.productionDate);
  const category = mapRecognizedCategory(data.category ?? "");
  const values: Partial<ProductFormValues> = {};

  if (name) {
    values.name = name;
  }

  if (expiresAt) {
    values.expiresAt = expiresAt;
  }

  if (manufacturedAt) {
    values.manufacturedAt = manufacturedAt;
  }

  if (category !== "none") {
    values.category = category;
  }

  return values;
}

export interface RecognizedProduct {
  values: Partial<ProductFormValues>;
  photoCount: number;
}

export async function recognizeProductPhotos(
  helpers: AuthRequestHelpers,
  photos: Blob[],
): Promise<Partial<ProductFormValues>> {
  if (photos.length === 0) {
    throw new RecognitionError("Снимки не получились. Попробуйте сфотографировать упаковку ещё раз.");
  }

  const prepared = await Promise.all(
    photos.map(async (photo) => {
      try {
        const image = await compressProductPhoto(photo);

        return {
          operationId: createUuid(),
          contentType: image.contentType,
          blob: image.blob,
        };
      } catch (error) {
        throw new RecognitionError(
          error instanceof ProductImageError ? error.message : PREPARE_ERROR,
        );
      }
    }),
  );

  const response = await prepareRecognitionImageUploads(
    helpers,
    prepared.map(({ operationId, contentType }) => ({ operationId, contentType })),
  );
  const uploads = response.uploads ?? [];

  const targets = prepared.map((item) => {
    const target = uploads.find((upload) => upload.operationId === item.operationId);

    if (!target) {
      throw new RecognitionError("Сервер не выдал адрес для загрузки снимка. Попробуйте ещё раз.");
    }

    return { target, blob: item.blob };
  });

  await Promise.all(targets.map(({ target, blob }) => putRecognitionImage(target, blob)));

  const result = await recognizeProduct(
    helpers,
    targets.map(({ target }) => target.imageKey),
  );

  return recognitionToFormValues(result);
}

export function describeRecognitionError(error: unknown): string {
  if (error instanceof RecognitionError) {
    return error.message;
  }

  if (error instanceof TypeError) {
    return "Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.";
  }

  if (isApiError(error)) {
    switch (error.status) {
      case 400:
        return "Сервер не смог обработать снимки. Попробуйте переснять упаковку.";
      case 401:
      case 403:
        return "Сессия истекла. Войдите снова и повторите съёмку.";
      case 404:
        return "Сервис распознавания не нашёл эти снимки. Попробуйте ещё раз.";
      case 429:
        return "Слишком много запросов. Подождите немного и повторите.";
      case 502:
        return "Хранилище снимков недоступно. Попробуйте ещё раз.";
      case 503:
        return "Сервис распознавания недоступен. Попробуйте позже или заполните вручную.";
      case 504:
        return "Распознавание заняло слишком много времени. Попробуйте ещё раз.";
      default:
        return GENERIC_ERROR;
    }
  }

  return GENERIC_ERROR;
}
