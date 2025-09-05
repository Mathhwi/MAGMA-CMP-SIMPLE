#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const execAsync = promisify(exec);

async function main() {
  // Create MCP server
  const server = new McpServer({
    name: 'magma-helper',
    version: '0.1.0',
  });

  // Register search tool with RAG
  server.registerTool(
    'search_magma_concepts',
    {
      title: 'Search Magma Concepts',
      description: 'Search for Magma mathematical concepts from the handbook',
      inputSchema: {
        query: z.string().describe('The concept to search for')
      }
    },
    async ({ query }) => {
      try {
        console.error(`🔍 검색 요청: "${query}"`);
        
        // Python 스크립트 경로 설정 (절대 경로)
        const workingDir = 'C:\\Users\\rjsgn\\OneDrive\\바탕 화면\\Magma_MCP\\magma-mcp-simple';
        const scriptPath = path.join(workingDir, 'search_vectordb.py');
        const command = `python "${scriptPath}" "${query.replace(/"/g, '\\"')}" 3`;
        
        console.error(`📍 실행 명령: ${command}`);
        console.error(`📂 작업 디렉토리: ${workingDir}`);
        
        const { stdout, stderr } = await execAsync(command, {
          encoding: 'utf8',
          timeout: 30000,
          cwd: workingDir, // 작업 디렉토리 명시적 설정
          env: { 
            ...process.env, 
            PYTHONIOENCODING: 'utf-8'
          }
        });
        
        if (stderr) {
          console.error(`⚠️ Python stderr: ${stderr}`);
        }
        
        console.error(`📤 Python stdout: ${stdout.substring(0, 200)}...`);
        
        const result = JSON.parse(stdout.trim());
        
        if (result.success && result.results && result.results.length > 0) {
          console.error(`✅ ${result.results.length}개 결과 발견`);
          
          const content = `**'${query}' 검색 결과 (Magma Handbook에서):**\n\n` +
            result.results.map((r: string, i: number) => 
              `**결과 ${i + 1}:**\n${r}\n\n---\n`
            ).join('\n');
          
          return {
            content: [{ type: 'text' as const, text: content }]
          };
        } else {
          console.error(`❌ 검색 결과 없음 또는 실패`);
          return {
            content: [{ type: 'text' as const, text: `'${query}'에 대한 정보를 Magma Handbook에서 찾을 수 없습니다.` }]
          };
        }
      } catch (error) {
        console.error(`💥 검색 오류: ${error}`);
        return {
          content: [{ type: 'text' as const, text: `검색 오류: ${error}` }],
          isError: true
        };
      }
    }
  );

  // Register code generation tool with RAG context
  server.registerTool(
    'generate_magma_code',
    {
      title: 'Generate Magma Code',
      description: 'Generate Magma code for mathematical operations',
      inputSchema: {
        description: z.string().describe('What you want to do in Magma')
      }
    },
    async ({ description }) => {
      try {
        console.error(`💻 코드 생성 요청: "${description}"`);
        
        // RAG에서 관련 정보 검색
        let contextualInfo = '';
        try {
          const workingDir = 'C:\\Users\\rjsgn\\OneDrive\\바탕 화면\\Magma_MCP\\magma-mcp-simple';
          const scriptPath = path.join(workingDir, 'search_vectordb.py');
          const searchCommand = `python "${scriptPath}" "${description.replace(/"/g, '\\"')}" 2`;
          
          const { stdout } = await execAsync(searchCommand, {
            encoding: 'utf8',
            timeout: 15000,
            cwd: workingDir,
            env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
          });
          
          const searchResult = JSON.parse(stdout.trim());
          if (searchResult.success && searchResult.results && searchResult.results.length > 0) {
            contextualInfo = `\n\n// 📖 관련 정보 (Magma Handbook에서):\n// ${searchResult.results[0].substring(0, 200).replace(/\n/g, '\n// ')}...\n`;
          }
        } catch (searchError) {
          console.error(`⚠️ RAG 검색 실패: ${searchError}`);
        }

        let code = '';
        const desc = description.toLowerCase();

        if (desc.includes('finite field') || desc.includes('galois field')) {
          code = `// 🔢 Finite Field (유한체) 생성 및 사용
// GF(p^n) 형태의 유한체 생성
F := GF(2^8);  // GF(256) 생성
F;

// 유한체의 원소들
a := F.1;      // 원시원소 (primitive element)
b := F!0;      // 영원소 (zero element)
c := F!1;      // 단위원소 (unit element)

// 기본 연산
sum := a + b;
product := a * c;
power := a^3;

// 유한체의 성질 확인
Order(F);           // 체의 크기
Characteristic(F);  // 표수 (characteristic)
DefiningPolynomial(F); // 정의 다항식`;

        } else if (desc.includes('group')) {
          code = `// 👥 Group (군) 생성 및 사용
G := CyclicGroup(12);  // 순환군 C_12
G;

// 군의 성질
Order(G);        // 군의 위수
Elements(G);     // 군의 모든 원소들

// 부분군 찾기
subgroups := Subgroups(G);
for H in subgroups do
    printf "부분군 위수: %o\\n", Order(H\`subgroup);
end for;

// 군 동형사상
IsIsomorphic(G, CyclicGroup(12));`;

        } else if (desc.includes('matrix')) {
          code = `// 📐 Matrix (행렬) 생성 및 연산
M := MatrixRing(Integers(), 3);  // 3x3 정수 행렬환
A := Matrix(M, [[1,2,3], [4,5,6], [7,8,9]]);
B := Matrix(M, [[9,8,7], [6,5,4], [3,2,1]]);

// 행렬 연산
sum := A + B;
product := A * B;
det_A := Determinant(A);
trace_A := Trace(A);

// 행렬의 성질
Rank(A);
IsInvertible(A);
if IsInvertible(A) then
    inv_A := A^(-1);
end if;`;

        } else if (desc.includes('polynomial')) {
          code = `// 📈 Polynomial (다항식) 생성 및 연산
P<x> := PolynomialRing(Rationals());
f := x^3 + 2*x^2 - x + 1;
g := x^2 - 1;

// 다항식 연산
sum := f + g;
product := f * g;
quotient, remainder := Quotrem(f, g);

// 다항식의 성질
Degree(f);
Coefficients(f);
Factorization(f);

// 근 찾기
roots := Roots(f);`;

        } else {
          code = `// ⚙️ Magma 기본 템플릿
// 수학적 구조 정의
// 예시: G := CyclicGroup(5);

// 연산 수행
// 예시: Order(G);

// 결과 확인 및 출력
// 예시: Elements(G);`;
        }

        return {
          content: [{ 
            type: 'text' as const, 
            text: `**"${description}"에 대한 Magma 코드:**\n\n\`\`\`magma\n${code}${contextualInfo}\n\`\`\`` 
          }]
        };
      } catch (error) {
        console.error(`💥 코드 생성 오류: ${error}`);
        return {
          content: [{ type: 'text' as const, text: `코드 생성 오류: ${error}` }],
          isError: true
        };
      }
    }
  );

  // Connect to stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  console.error('🎯 Magma MCP Server with RAG running on stdio');
}

main().catch((error) => {
  console.error('💥 Server error:', error);
  process.exit(1);
});