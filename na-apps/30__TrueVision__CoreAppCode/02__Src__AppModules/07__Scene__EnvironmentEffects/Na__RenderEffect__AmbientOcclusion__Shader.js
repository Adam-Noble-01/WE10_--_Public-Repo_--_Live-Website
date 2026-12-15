// =============================================================================
// TRUEVISION3D - SSAO SHADER SOURCE (GLSL)
// =============================================================================
//
// FILE       : Na__RenderEffect__AmbientOcclusion__Shader.js
// NAMESPACE  : Na__AoShader
// PURPOSE    : GLSL source strings for the SSAO and AO-blur post-processing
//              passes, kept separate from the JS orchestration logic.
//
// SHADERS:
//   1. SSAO pass (vertex + fragment)  —  hemisphere-sampled screen-space
//      ambient occlusion with logarithmic depth buffer inversion.
//   2. AO blur pass (vertex + fragment)  —  lightweight 5x5 gaussian blur
//      applied after the SSAO pass to smooth per-pixel noise artefacts.
//
// LOGARITHMIC DEPTH NOTES:
//   Three.js writes:
//     gl_FragDepth = log2(1.0 + clipW) / log2(cameraFar + 1.0)
//   Inversion used here:
//     clipW = pow(cameraFar + 1.0, storedDepth) - 1.0
//   This is the same formula proven in the fog pass
//   (Na__Scene__DefaultFogEffect.js).
//
// -----------------------------------------------------------------------------
//
// DEVELOPMENT LOG:
// 15-Dec-2026 - Version 1.2.0 (TrueVision3D v2.190.46, ValeVision3D v2.99.60)
// - Alpha-weighted AO bypass: texel.a < 0.004 skips SSAO completely, and intermediate
//   alpha values blend finalAo with 1.0 via mix(1.0, ao, texel.a) so translucent
//   vegetation bypasses AO cleanly while preserving background wall shadows in proportion.
//
// 15-Nov-2026 - Version 1.1.0 (v2.185.0, from ValeVision 3D v2.84.0)
// - Alpha 0 in the scene colour means no occlusion on this pixel, for the linework
//   plants' and people's fills. Nothing else writes it, so a project without them
//   is unchanged.
//
// =============================================================================


// -----------------------------------------------------------------------------
// REGION | Shared Vertex Shader
// -----------------------------------------------------------------------------

    // SHADER SOURCE | Fullscreen-quad vertex shader (reused by both passes)
    // ------------------------------------------------------------
    const Na__AoShader__VertexSource = /* glsl */`
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | SSAO Fragment Shader
// -----------------------------------------------------------------------------

    // SHADER SOURCE | SSAO fragment shader (requires sampleCount via template)
    // ------------------------------------------------------------
    function Na__AoShader__FragmentSource(sampleCount) {
        return /* glsl */`
            precision highp float;

            uniform sampler2D tDiffuse;
            uniform sampler2D tDepth;
            uniform float     uCameraFar;
            uniform float     uCameraNear;
            uniform mat4      uInverseProjectionMatrix;
            uniform mat4      uProjectionMatrix;
            uniform vec2      uResolution;
            uniform float     uAoRadius;
            uniform float     uAoIntensity;
            uniform float     uAoBias;
            uniform vec3      uKernel[${sampleCount}];
            uniform float     uAoEnabled;
            uniform float     uAoCullDistance;
            uniform int       uAoActiveSamples;
            uniform float     uAoNoiseOffset;
            uniform int       uDebugMode;

            varying vec2 vUv;

            // Invert Three.js logarithmic depth buffer encoding.
            // Three.js writes: gl_FragDepthEXT = log2(1.0 + w) / log2(far + 1.0)
            // Inversion: clipW = pow(far + 1.0, storedDepth) - 1.0
            float reconstructClipW(float storedDepth) {
                return pow(uCameraFar + 1.0, storedDepth) - 1.0;
            }

            // Reconstruct the view-space position for a given screen UV.
            // Builds a ray through the pixel via the inverse projection matrix,
            // then scales it by the recovered clip-space W (distance from camera).
            vec3 getViewPosition(vec2 screenUv) {
                float depth = texture2D(tDepth, screenUv).x;
                if (depth >= 1.0) return vec3(0.0);

                float clipW = reconstructClipW(depth);

                vec2 ndc = screenUv * 2.0 - 1.0;
                vec4 clipPos = vec4(ndc, 0.0, 1.0);
                vec4 viewRay = uInverseProjectionMatrix * clipPos;
                vec3 viewDir = normalize(viewRay.xyz / viewRay.w);

                return viewDir * (clipW / max(-viewDir.z, 0.0001));
            }

            // OUTPUT CONVENTION:
            // RGB = sharp, unmodified scene colour (passed through from tDiffuse).
            // Alpha = AO factor (1.0 = no shadow, <1.0 = occluded).
            // The downstream AO-blur pass blurs ONLY the alpha channel and
            // then composites: sharpRgb * blurredAlpha.  This keeps geometry
            // edges perfectly crisp while smoothing the noisy AO boundaries.

            void main() {
                vec4 texel = texture2D(tDiffuse, vUv);

                if (uAoEnabled < 0.5) {
                    gl_FragColor = vec4(texel.rgb, 1.0);
                    return;
                }

                // A SURFACE THAT ASKS NOT TO BE SHADED says so with alpha 0, which the
                // passes before this one carry through. Translucent AO-bypassing surfaces
                // (such as vegetation with Vegetation Shadows off) attenuate alpha by
                // (1 - opacity), leaving texel.a as the background share that receives AO.
                // Everything else in the scene leaves alpha at 1.
                if (texel.a < 0.004) {
                    gl_FragColor = vec4(texel.rgb, 1.0);
                    return;
                }

                float centerDepth = texture2D(tDepth, vUv).x;

                // --- Debug visualisation modes (set via AppConfig DebugMode) ---
                if (uDebugMode == 1) {
                    gl_FragColor = vec4(vec3(centerDepth), 1.0);
                    return;
                }

                if (centerDepth >= 1.0) {
                    gl_FragColor = vec4(texel.rgb, 1.0);
                    return;
                }

                if (uDebugMode == 2) {
                    vec3 vp = getViewPosition(vUv);
                    float normalizedZ = clamp(-vp.z / uCameraFar, 0.0, 1.0);
                    gl_FragColor = vec4(vec3(normalizedZ), 1.0);
                    return;
                }

                vec3 viewPos = getViewPosition(vUv);

                // Cull distance — skip the expensive kernel loop for pixels
                // beyond the configured maximum AO range from the camera.
                // Uses a smooth fade-out over the last 20% of the cull range
                // so the AO doesn't pop off abruptly at the boundary.
                float pixelDist = -viewPos.z;
                if (uAoCullDistance > 0.0 && pixelDist > uAoCullDistance) {
                    gl_FragColor = vec4(texel.rgb, 1.0);
                    return;
                }
                float cullFade = 1.0;
                if (uAoCullDistance > 0.0) {
                    float fadeStart = uAoCullDistance * 0.8;
                    cullFade = 1.0 - smoothstep(fadeStart, uAoCullDistance, pixelDist);
                }

                vec3 normal  = normalize(cross(dFdx(viewPos), dFdy(viewPos)));

                if (uDebugMode == 3) {
                    gl_FragColor = vec4(normal * 0.5 + 0.5, 1.0);
                    return;
                }

                // Per-pixel noise rotation to break banding.
                //
                // PER-SUPERSAMPLE ROTATION | uAoNoiseOffset
                // vUv is the fullscreen quad's UV, not the scene's, so the jitter
                // that moves a refinement sample does NOT move it: every one of the
                // burst's sixteen passes handed this fragment the same angle, and
                // sixteen copies of one noise pattern average to that same pattern.
                // The offset advances by the golden ratio per sample, which spreads
                // the rotations evenly and decorrelates them, so the burst averages
                // sixteen independent estimates and converges to a far larger
                // effective kernel for no extra work. It is ZERO on an ordinary
                // frame: a pattern fixed to the screen is what stops a moving image
                // from fizzing, and there is nothing to average there anyway.
                // The offset is added AFTER the hash is folded into 0..1, never
                // inside it: 43758.5453 already spends most of a highp mantissa,
                // so adding a fraction to that product would quantise the offset
                // to a handful of distinct values and half the samples would share
                // a rotation. The caller pre-folds the offset into 0..1 too.
                float aoHash     = fract(sin(dot(vUv * uResolution, vec2(12.9898, 78.233))) * 43758.5453);
                float noiseAngle = fract(aoHash + uAoNoiseOffset) * 6.283185;
                float cosA = cos(noiseAngle);
                float sinA = sin(noiseAngle);

                // Build TBN matrix to orient hemisphere to surface normal
                vec3 tangent = abs(normal.y) < 0.999
                    ? normalize(cross(normal, vec3(0.0, 1.0, 0.0)))
                    : normalize(cross(normal, vec3(1.0, 0.0, 0.0)));
                vec3 bitangent = cross(normal, tangent);
                mat3 TBN = mat3(tangent, bitangent, normal);

                float occlusion   = 0.0;
                float validCount  = 0.0;

                for (int i = 0; i < ${sampleCount}; i++) {
                    if (i >= uAoActiveSamples) break;                  // <-- Runtime budget; the loop bound stays constant for the unroll

                    // SCALE AGAINST THE ACTIVE COUNT, NOT THE KERNEL SIZE.
                    // uKernel holds unit directions only. The cosine weighting that
                    // pulls early samples in toward the surface is applied here,
                    // against however many samples THIS frame is walking. Bake it
                    // into the array as before and a reduced budget inherits a
                    // PREFIX of that weighting - every sample bunched against the
                    // surface, a hard contact line with none of the falloff - so the
                    // moving image would not match the still it settles into. At the
                    // full count this is the old expression exactly.
                    float t     = float(i) / float(uAoActiveSamples);
                    float scale = 0.1 + t * t * 0.9;

                    vec3 ks = uKernel[i] * scale;
                    vec3 rotatedSample = vec3(
                        ks.x * cosA - ks.y * sinA,
                        ks.x * sinA + ks.y * cosA,
                        ks.z
                    );

                    vec3 samplePos = viewPos + TBN * rotatedSample * uAoRadius;

                    vec4 projected = uProjectionMatrix * vec4(samplePos, 1.0);
                    vec2 sampleUv  = (projected.xy / projected.w) * 0.5 + 0.5;

                    if (sampleUv.x < 0.0 || sampleUv.x > 1.0 || sampleUv.y < 0.0 || sampleUv.y > 1.0) continue;

                    float sampleStoredDepth = texture2D(tDepth, sampleUv).x;
                    if (sampleStoredDepth >= 1.0) continue;

                    vec3 actualViewPos = getViewPosition(sampleUv);

                    // Occlusion: actual surface is closer to camera than our sample point.
                    // In view space z is negative; more negative = further from camera.
                    float depthDiff = actualViewPos.z - samplePos.z;

                    // Range check prevents contribution from surfaces far beyond the AO radius
                    float rangeCheck = smoothstep(0.0, 1.0, uAoRadius / (abs(depthDiff) + 0.0001));

                    // TANGENT-PLANE GATE | an occluder has to RISE OUT of the surface.
                    // The depth test alone cannot tell a wall from the floor itself. At a
                    // grazing view one screen pixel spans a long stretch of ground, so the
                    // surface point read back at a sample's screen position can sit metres
                    // along the floor from the pixel being shaded - and a little nearer the
                    // camera than the sample hovering above it, which the depth test calls
                    // occluded. On open ground that is a grey wash that grows with distance
                    // and grain while moving (measured on a clean plane at 12 degrees:
                    // 0.02/0.05/0.15/0.28 mean occlusion near-to-far, where the truth is
                    // zero). The found point is therefore also measured against the tangent
                    // plane of the shaded pixel: only elevation above that plane counts. A
                    // floor point is in the plane and contributes nothing however coarse the
                    // depth; a wall point stands above it and counts as before (the same
                    // corner measured 0.114 before, 0.091 after). Faded in from one bias to
                    // four so the gate has no hard edge of its own.
                    vec3  toOccluder = actualViewPos - viewPos;
                    float elevation  = dot(toOccluder, normal);
                    float planeGate  = smoothstep(uAoBias, uAoBias * 4.0, elevation);

                    float aoContrib  = step(uAoBias, depthDiff) * rangeCheck * planeGate;

                    occlusion  += aoContrib;
                    validCount += 1.0;
                }

                float aoFactor = (validCount > 0.0) ? (occlusion / validCount) : 0.0;

                if (uDebugMode == 4) {
                    gl_FragColor = vec4(vec3(aoFactor), 1.0);
                    return;
                }

                // CLAMPED, BECAUSE INTENSITY IS ALLOWED PAST 1.
                // This is written to a HalfFloat target, which STORES a negative
                // number rather than clamping it, and the blur pass then averages
                // that alpha across 5x5. So an intensity of 2.4 - where anything
                // more occluded than aoFactor 0.417 goes negative, reaching -1.4 in
                // a deep corner - does not simply bottom out at black: the negative
                // is smeared into the neighbours, dragging a halo around every
                // corner darker than the maths intends, and only clips to black at
                // the very end when rgb is multiplied by it. Clamping here makes a
                // strong setting saturate cleanly instead, and is a no-op for any
                // intensity low enough that the term never went negative anyway.
                float rawAo   = clamp(1.0 - aoFactor * uAoIntensity * cullFade, 0.0, 1.0);
                float finalAo = mix(1.0, rawAo, clamp(texel.a, 0.0, 1.0));

                // Store sharp colour in RGB, AO factor in alpha for blur pass
                gl_FragColor = vec4(texel.rgb, finalAo);
            }
        `;
    }
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | AO Blur Fragment Shader
// -----------------------------------------------------------------------------

    // SHADER SOURCE | Alpha-only 5x5 Gaussian blur for AO noise smoothing.
    //
    // The upstream SSAO pass stores the sharp scene colour in RGB and the
    // raw AO factor in the alpha channel.  This blur pass reads the center
    // pixel's RGB (keeping geometry perfectly crisp) and blurs ONLY the
    // alpha channel across a 5x5 gaussian kernel.  The final output is:
    //
    //   gl_FragColor = vec4(sharpRgb * blurredAo, 1.0)
    //
    // This ensures AO shadow edges are softened while lines, textures and
    // geometry remain razor-sharp.
    //
    // uBlurRadius controls the texel spread multiplier (1.0 = standard 5x5).
    // ------------------------------------------------------------
    const Na__AoBlurShader__FragmentSource = /* glsl */`
        precision highp float;

        uniform sampler2D tDiffuse;
        uniform vec2      uResolution;
        uniform float     uBlurRadius;

        varying vec2 vUv;

        void main() {
            vec2  texelSize = 1.0 / uResolution;
            vec4  center    = texture2D(tDiffuse, vUv);

            // Blur only the alpha channel (AO factor)
            float aoSum  = 0.0;
            float totalW = 0.0;

            for (int x = -2; x <= 2; x++) {
                for (int y = -2; y <= 2; y++) {
                    vec2  offset = vec2(float(x), float(y)) * texelSize * uBlurRadius;
                    float weight = exp(-float(x * x + y * y) / 4.0);
                    aoSum  += texture2D(tDiffuse, vUv + offset).a * weight;
                    totalW += weight;
                }
            }

            float blurredAo = aoSum / totalW;

            // Composite: sharp scene colour * smoothed AO factor
            gl_FragColor = vec4(center.rgb * blurredAo, 1.0);
        }
    `;
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------


// -----------------------------------------------------------------------------
// REGION | Module Exports
// -----------------------------------------------------------------------------

    // MODULE EXPORTS | Shader Sources
    // ------------------------------------------------------------
    export {
        Na__AoShader__VertexSource,
        Na__AoShader__FragmentSource,
        Na__AoBlurShader__FragmentSource
    };
    // ------------------------------------------------------------

// endregion -------------------------------------------------------------------
