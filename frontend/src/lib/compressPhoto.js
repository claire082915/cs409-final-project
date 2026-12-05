import imageCompression from 'browser-image-compression'

// Picked by eye, sharp enough for the largest photo the app shows
const MAX_SIDE_PX = 1600
// Same as the backend's limit, room photos keep more detail for detection
export const ROOM_PHOTO_MAX_SIDE_PX = 2048
// A guess that keeps uploads quick on phone data
const MAX_SIZE_MB = 1

export function compressPhoto(file, maxSidePx = MAX_SIDE_PX) {
  return imageCompression(file, {
    maxWidthOrHeight: maxSidePx,
    maxSizeMB: MAX_SIZE_MB,
    useWebWorker: true,
  })
}
