import * as T from 'three'
import { normal, type Plane } from '@/shared/lib/viewport'

const colors = ['#943d45', '#367552', '#365c97'].map((value) => new T.Color(value))
const minorColor = new T.Color(0x282b32)
const majorColor = new T.Color(0x353942)

// Draw the working plane, not a finite square around the camera's focus.
// One screen quad costs the same geometry even when a shallow view approaches the horizon.
export class ViewportGrid extends T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  constructor() {
    super(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      uniforms: {
        inverseProjection: { value: new T.Matrix4() },
        cameraWorld: { value: new T.Matrix4() },
        planeAxis: { value: 2 },
        planeHeight: { value: 0 },
        spacing: { value: 10 },
        minorColor: { value: minorColor },
        majorColor: { value: majorColor },
        axisColors: { value: colors },
      },
      vertexShader: `
        uniform mat4 inverseProjection;
        varying vec3 rayStart;
        varying vec3 rayDelta;
        void main() {
          vec4 nearPoint = inverseProjection * vec4(position.xy, -1.0, 1.0);
          vec4 middlePoint = inverseProjection * vec4(position.xy, 0.0, 1.0);
          rayStart = nearPoint.xyz / nearPoint.w;
          rayDelta = middlePoint.xyz / middlePoint.w - rayStart;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform mat4 cameraWorld;
        uniform mat4 projectionMatrix;
        uniform int planeAxis;
        uniform float planeHeight;
        uniform float spacing;
        uniform vec3 minorColor;
        uniform vec3 majorColor;
        uniform vec3 axisColors[3];
        varying vec3 rayStart;
        varying vec3 rayDelta;

        float lineAlpha(float coordinate, float step, float span) {
          float distanceToLine = abs(fract(coordinate / step + 0.5) - 0.5) * step;
          // Fade unresolved lines rather than aliasing heavily near the horizon.
          return (1.0 - smoothstep(0.0, span, distanceToLine))
            * (1.0 - smoothstep(step * 0.35, step, span));
        }

        void main() {
          vec3 start = (cameraWorld * vec4(rayStart, 1.0)).xyz;
          vec3 delta = normalize(mat3(cameraWorld) * rayDelta);
          float divisor = delta[planeAxis];
          float nonzero = abs(divisor) < 1e-7 ? (divisor < 0.0 ? -1e-7 : 1e-7) : divisor;
          float distanceToPlane = (planeHeight - start[planeAxis]) / nonzero;
          vec3 hit = start + delta * distanceToPlane;
          vec3 span = max(fwidth(hit), vec3(1e-5));
          vec4 clip = projectionMatrix * vec4(rayStart + normalize(rayDelta) * distanceToPlane, 1.0);
          if (abs(divisor) < 1e-7 || distanceToPlane < 0.0 || clip.z > clip.w) discard;

          float minor = 0.0;
          float major = 0.0;
          float axesAlpha = 0.0;
          vec3 axisColor = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            if (i == planeAxis) continue;
            minor = max(minor, lineAlpha(hit[i], spacing, span[i]));
            major = max(major, lineAlpha(hit[i], spacing * 5.0, span[i]));
            float axis = 1.0 - smoothstep(0.0, span[i], abs(hit[i]));
            axisColor += axisColors[3 - i - planeAxis] * axis;
            axesAlpha += axis;
          }
          vec3 color = mix(minorColor, majorColor, major);
          color = mix(color, axisColor / max(axesAlpha, 1e-5), min(axesAlpha, 1.0));
          gl_FragColor = vec4(color, max(max(minor, major), min(axesAlpha, 1.0)));
          gl_FragDepth = 0.5 * (clip.z / clip.w + 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    }))
    this.frustumCulled = false
    this.renderOrder = -2
  }

  update(plane: Plane, height: number, step: number, scale: number) {
    let size = step
    const downFactors = [0.5, 0.4, 0.5]
    for (let d = 0; size * scale > 72 && size > 0.01 && d < 12; d++) size *= downFactors[d % 3]
    while (size * scale < 13) size *= 2
    const { uniforms } = this.material
    uniforms.planeAxis.value = normal(plane)
    uniforms.planeHeight.value = height
    uniforms.spacing.value = size
  }

  onBeforeRender(_renderer: T.WebGLRenderer, _scene: T.Scene, camera: T.Camera) {
    const { uniforms } = this.material
    uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse)
    uniforms.cameraWorld.value.copy(camera.matrixWorld)
    this.material.uniformsNeedUpdate = true
  }
}
