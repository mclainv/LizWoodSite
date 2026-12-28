/** Previews never touch production data: they get their own database. */
export const databases = {
  production: { name: 'lizwood', id: 'b0f5eb34-23e8-4d98-82a4-265e8f140047' },
  preview: { name: 'lizwood-preview', id: '9c68bc08-0744-4ecf-a936-64904e89a34d' },
}

/** The buckets that hold the files each database names. */
export const mediaBuckets = { production: 'lizwood-media', preview: 'lizwood-preview-media' }
