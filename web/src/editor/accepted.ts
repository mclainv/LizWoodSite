/** The pictures that can go on a Board, and what their files end in. */
export const PICTURES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
/** In bytes. */
export const LARGEST_PICTURE = 30 * 2 ** 20

export const NOT_A_PICTURE = 'Only JPEG, PNG and WebP pictures can go on a Board.'
export const TOO_LARGE = 'That picture is over 30 MB. Save it smaller, and try again.'
