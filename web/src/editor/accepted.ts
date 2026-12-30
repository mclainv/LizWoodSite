// The files that Liz can send, and what is said of any other.

/** By their type, with what their files end in. */
export const PICTURES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const VIDEO = 'video/mp4'

// In bytes.
export const LARGEST_PICTURE = 30 * 2 ** 20
export const LARGEST_VIDEO = 100 * 2 ** 20
/** A video goes up in parts of this size, the last of which may be smaller. */
export const PART = 10 * 2 ** 20

export const NOT_A_PICTURE = 'Only JPEG, PNG and WebP pictures can go here.'
export const NOT_FOR_A_GALLERY = 'Only JPEG, PNG and WebP pictures and MP4 videos can go in a Gallery.'
export const TOO_LARGE = 'That picture is over 30 MB. Save it smaller, and try again.'
export const VIDEO_TOO_LARGE = 'That video is over 100 MB. The developer can make it smaller.'
