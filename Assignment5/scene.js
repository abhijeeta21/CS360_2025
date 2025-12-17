////////////////////////////////////////////////////////////////////////
// WebGL Ray Tracing Implementation
////////////////////////////////////////////////////////////////////////

// Global rendering context and variables
let graphicsContext;
let renderCanvas;
let compiledShaderProgram;
let vertexPositionAttribute;

// Scene configuration
const eyePosition = [0.0, 0.0, 2.0];
const illuminationSource = [-2.0, 1.5, 2.0];

// Rendering flags
let enableReflections = true;
let enableShadows = true;

// Shader source - Vertex processing
const vsSource = `#version 300 es
in vec3 aPosition;

void main() {
    gl_Position = vec4(aPosition, 1.0);
}`;

// Shader source - Fragment processing
const fsSource = `#version 300 es
precision highp float;

uniform vec3 cameraPos;
uniform float canvasWidth;
uniform float canvasHeight;
uniform vec3 lightPos;
uniform bool reflectFlag;
uniform bool shadowFlag;

out vec4 fragColor;

// Geometric primitive definition
struct Sphere {
    vec3 center;
    float radius;
    vec3 color;
    float reflectivity;
    float specular;
};

// Light ray definition
struct Ray {
    vec3 origin;
    vec3 direction;
};

// Ray-sphere intersection test
float intersectSphere(Ray ray, Sphere sphere) {
    vec3 oc = ray.origin - sphere.center;
    float a = dot(ray.direction, ray.direction);
    float b = 2.0 * dot(oc, ray.direction);
    float c = dot(oc, oc) - sphere.radius * sphere.radius;
    float discriminant = b * b - 4.0 * a * c;

    if (discriminant < 0.0) {
        return 0.0;
    } else {
        float root1 = (-b - sqrt(discriminant)) / (2.0 * a);
        float root2 = (-b + sqrt(discriminant)) / (2.0 * a);
        return min(root1, root2);
    }
}

// Shadow ray casting
bool isInShadow(vec3 point, Sphere sphere) {
    Ray shadowRay;
    shadowRay.direction = normalize(lightPos - point);
    shadowRay.origin = point + 0.001 * shadowRay.direction;
    if (intersectSphere(shadowRay, sphere) > 0.0) {
        return true;
    }
    return false;
}

void main() {
    // Scene geometry setup
    const int num = 7;
    Sphere sphere[num];
    
    sphere[0].center = vec3(-0.4, -1.0, 0.0);
    sphere[0].radius = 0.5;
    sphere[0].color = vec3(0.2, 0.8, 0.2);
    sphere[0].reflectivity = 0.3;
    sphere[0].specular = 5.0;

    sphere[1].center = vec3(0.5, -0.9, -0.15);
    sphere[1].radius = 0.5;
    sphere[1].color = vec3(0.4, 0.8, 0.4);
    sphere[1].reflectivity = 0.3;
    sphere[1].specular = 7.0;

    sphere[2].center = vec3(0.9, 0.0, -0.25);
    sphere[2].radius = 0.5;
    sphere[2].color = vec3(0.0, 0.8, 0.8);
    sphere[2].reflectivity = 0.3;
    sphere[2].specular = 9.0;

    sphere[3].center = vec3(0.6, 0.8, -0.43);
    sphere[3].radius = 0.5;
    sphere[3].color = vec3(0.0, 0.5, 0.8);
    sphere[3].reflectivity = 0.3;
    sphere[3].specular = 11.0;

    sphere[4].center = vec3(-0.3, 1.2, -0.45);
    sphere[4].radius = 0.5;
    sphere[4].color = vec3(0.0, 0.2, 0.8);
    sphere[4].reflectivity = 0.3;
    sphere[4].specular = 13.0;

    sphere[5].center = vec3(-1.0, 0.6, -0.6);
    sphere[5].radius = 0.5;
    sphere[5].color = vec3(0.5, 0.1, 0.8);
    sphere[5].reflectivity = 0.3;
    sphere[5].specular = 15.0;

    sphere[6].center = vec3(-0.7, 0.0, -1.15);
    sphere[6].radius = 0.6;
    sphere[6].color = vec3(0.8, 0.2, 0.8);
    sphere[6].reflectivity = 0.3;
    sphere[6].specular = 17.0;

    // Primary ray generation
    Ray ray;
    ray.origin = cameraPos;
    vec2 screenPos = gl_FragCoord.xy / vec2(canvasWidth, canvasHeight);
    float aspect = canvasWidth / canvasHeight;
    ray.direction = normalize(vec3((screenPos.x * 2.0 - 1.0)*aspect, screenPos.y * 2.0 - 1.0, -1.0));
    
    // Find closest intersection
    float t = -1.0;
    int index = -1;
    for (int i = 0; i < num; i++) {
        float temp = intersectSphere(ray, sphere[i]);
        if (temp > 0.0) {
            if (t < 0.0) {
                t = temp;
                index = i;
            }
            else {
                if (temp < t) {
                    t = temp;
                    index = i;
                }
            }
        }
    }
    
    if (t > 0.0 && index >= 0) {
        // Surface interaction calculations
        vec3 hitPoint = ray.origin + t * ray.direction;
        vec3 normal = normalize(hitPoint - sphere[index].center);

        // Reflection ray setup
        Ray reflectionRay;
        reflectionRay.origin = hitPoint + 0.001 * normal;
        reflectionRay.direction = reflect(ray.direction, normal);

        vec3 baseColor;

        // Secondary ray intersection
        t = -1.0;
        int reflectionIndex = -1;
        for (int i = 0; i < num; i++) {
            float temp = intersectSphere(reflectionRay, sphere[i]);
            if (temp > 0.0) {
                if (t < 0.0) {
                    t = temp;
                    reflectionIndex = i;
                }
                else {
                    if (temp < t) {
                        t = temp;
                        reflectionIndex = i;
                    }
                }
            }
        }
        
        Ray secondaryReflectionRay;

        // Reflection color calculation
        if (reflectFlag && t > 0.0 && reflectionIndex >= 0) {
            vec3 secondHitPoint = reflectionRay.origin + t * reflectionRay.direction;
            vec3 secondNormal = normalize(secondHitPoint - sphere[reflectionIndex].center);
            secondaryReflectionRay.origin = secondHitPoint + 0.001 * secondNormal;
            secondaryReflectionRay.direction = reflect(reflectionRay.direction, secondNormal);

            baseColor = sphere[reflectionIndex].color;
            vec3 ambient = baseColor * 0.2;
            vec3 lightDirection = normalize(lightPos - secondHitPoint);
            float diff = max(dot(secondNormal, lightDirection), 0.0);
            vec3 diffuse = diff * baseColor;
            float spec = pow(max(dot(lightDirection, secondaryReflectionRay.direction), 0.0), sphere[reflectionIndex].specular);
            vec3 specular = spec * vec3(1.0);
            baseColor = ambient + diffuse + specular;
            
            baseColor = mix(sphere[index].color, baseColor, sphere[index].reflectivity);
        }
        else {
            baseColor = sphere[index].color;
        }

        // Shadow computation
        bool shadow = false;
        for (int i = 0; i < num; i++) {
            if (i != index) {
                shadow = isInShadow(hitPoint, sphere[i]);
                if (shadow) {
                    break;
                }
            }
        }

        // Phong illumination model
        vec3 ambient = baseColor * 0.3;
        vec3 lightDirection = normalize(lightPos - hitPoint);
        float diff = max(dot(normal, lightDirection), 0.0);
        vec3 diffuse = diff * baseColor;
        float spec = pow(max(dot(lightDirection, reflectionRay.direction), 0.0), sphere[index].specular);
        vec3 specular = spec * vec3(1.0);

        vec3 finalColor;
        if (shadowFlag && shadow) {
            finalColor = ambient;
        }
        else finalColor = ambient + diffuse + specular;
        
        fragColor = vec4(finalColor, 1.0);
    }
    else {
        fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    }
}`;

// Compile vertex shader
function compileVertexShader(sourceCode) {
    const shader = graphicsContext.createShader(graphicsContext.VERTEX_SHADER);
    graphicsContext.shaderSource(shader, sourceCode);
    graphicsContext.compileShader(shader);
    
    if (!graphicsContext.getShaderParameter(shader, graphicsContext.COMPILE_STATUS)) {
        alert(graphicsContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

// Compile fragment shader
function compileFragmentShader(sourceCode) {
    const shader = graphicsContext.createShader(graphicsContext.FRAGMENT_SHADER);
    graphicsContext.shaderSource(shader, sourceCode);
    graphicsContext.compileShader(shader);
    
    if (!graphicsContext.getShaderParameter(shader, graphicsContext.COMPILE_STATUS)) {
        alert(graphicsContext.getShaderInfoLog(shader));
        return null;
    }
    return shader;
}

// Create and link shader program
function createShaderProgram() {
    const program = graphicsContext.createProgram();

    const vShader = compileVertexShader(vsSource);
    const fShader = compileFragmentShader(fsSource);

    graphicsContext.attachShader(program, vShader);
    graphicsContext.attachShader(program, fShader);
    graphicsContext.linkProgram(program);

    if (!graphicsContext.getProgramParameter(program, graphicsContext.LINK_STATUS)) {
        console.log(graphicsContext.getShaderInfoLog(vShader));
        console.log(graphicsContext.getShaderInfoLog(fShader));
    }

    graphicsContext.useProgram(program);
    return program;
}

// Initialize WebGL context
function setupWebGLContext(canvas) {
    try {
        graphicsContext = canvas.getContext("webgl2");
        graphicsContext.viewportWidth = canvas.width;
        graphicsContext.viewportHeight = canvas.height;
    } catch (e) {}
    if (!graphicsContext) {
        alert("WebGL initialization failed");
    }
}

// Utility: Convert degrees to radians
function degToRad(degrees) {
    return (degrees * Math.PI) / 180;
}

// Main rendering function
function renderFrame() {
    graphicsContext.viewport(0, 0, graphicsContext.viewportWidth, graphicsContext.viewportHeight);
    graphicsContext.clearColor(0.9, 0.9, 0.95, 1.0);
    graphicsContext.clear(graphicsContext.COLOR_BUFFER_BIT);

    // Pass uniforms to shader
    graphicsContext.uniform3fv(graphicsContext.getUniformLocation(compiledShaderProgram, "cameraPos"), eyePosition);
    graphicsContext.uniform3fv(graphicsContext.getUniformLocation(compiledShaderProgram, "lightPos"), illuminationSource);
    graphicsContext.uniform1f(graphicsContext.getUniformLocation(compiledShaderProgram, "canvasWidth"), renderCanvas.width);
    graphicsContext.uniform1f(graphicsContext.getUniformLocation(compiledShaderProgram, "canvasHeight"), renderCanvas.height);
    graphicsContext.uniform1i(graphicsContext.getUniformLocation(compiledShaderProgram, "reflectFlag"), enableReflections);
    graphicsContext.uniform1i(graphicsContext.getUniformLocation(compiledShaderProgram, "shadowFlag"), enableShadows);
    
    // Full-screen quad vertices
    const quadVertices = new Float32Array([
        -1, 1, 0, 1, 1, 0, -1, -1, 0, -1, -1, 0, 1, 1, 0, 1, -1, 0,
    ]);

    const vertexBuffer = graphicsContext.createBuffer();
    graphicsContext.bindBuffer(graphicsContext.ARRAY_BUFFER, vertexBuffer);
    graphicsContext.bufferData(graphicsContext.ARRAY_BUFFER, quadVertices, graphicsContext.STATIC_DRAW);

    const positionAttrib = graphicsContext.getAttribLocation(compiledShaderProgram, "aPosition");
    graphicsContext.vertexAttribPointer(positionAttrib, 3, graphicsContext.FLOAT, false, 0, 0);
    graphicsContext.enableVertexAttribArray(positionAttrib);
    
    graphicsContext.drawArrays(graphicsContext.TRIANGLES, 0, 6);
}

// Update rendering mode
function updateRenderMode(reflections, shadows) {
    enableReflections = reflections;
    enableShadows = shadows;
    renderFrame();
}

// Application entry point
function initializeApplication() {
    renderCanvas = document.getElementById("scene");
    
    const lightController = document.getElementById("lightSlider");
    lightController.addEventListener('input', function () {
        illuminationSource[0] = parseFloat(lightController.value);
        renderFrame();
    });

    setupWebGLContext(renderCanvas);
    compiledShaderProgram = createShaderProgram();
    renderFrame();
}