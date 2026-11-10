declare module '*.css'
declare module '*.svg' {
  const src: string
  export default src
}

declare module 'hls.js/light' {
  export * from 'hls.js'
  export { default } from 'hls.js'
}
