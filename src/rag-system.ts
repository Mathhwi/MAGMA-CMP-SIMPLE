import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export class MagmaRAGSystem {
  private isInitialized = false;

  constructor() {
    console.error('🔧 MagmaRAGSystem 인스턴스 생성');
  }

  async initialize(): Promise<void> {
    console.error('🔄 RAG 시스템 초기화 시작...');
    
    try {
      // 1. 필수 파일들 존재 확인
      await this.validateRequiredFiles();
      
      // 2. Python 환경 테스트
      await this.validatePythonEnvironment();
      
      // 3. 벡터 DB 연결 테스트
      await this.validateVectorDatabase();
      
      this.isInitialized = true;
      console.error('✅ RAG 시스템 초기화 성공');
      
    } catch (error) {
      console.error('❌ RAG 시스템 초기화 실패:', error);
      this.isInitialized = false;
      throw error; // 초기화 실패시 서버 시작을 중단해야 함
    }
  }

  private async validateRequiredFiles(): Promise<void> {
    const requiredFiles = [
      { path: path.join(process.cwd(), 'vectordb', 'chroma.sqlite3'), name: '벡터 DB 파일' },
      { path: path.join(process.cwd(), 'search_vectordb.py'), name: 'Python 검색 스크립트' }
    ];

    for (const file of requiredFiles) {
      if (!fs.existsSync(file.path)) {
        throw new Error(`${file.name}이 존재하지 않습니다: ${file.path}`);
      }
      console.error(`✓ ${file.name} 확인됨`);
    }
  }

  private async validatePythonEnvironment(): Promise<void> {
    try {
      const { stdout, stderr } = await execAsync('python --version', { 
        timeout: 5000,
        env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
      });
      
      console.error(`✓ Python 환경 확인: ${stdout.trim()}`);
      
      if (stderr && stderr.includes('not found')) {
        throw new Error('Python이 설치되지 않았거나 PATH에 없습니다');
      }
    } catch (error) {
      throw new Error(`Python 환경 검증 실패: ${error}`);
    }
  }

  private async validateVectorDatabase(): Promise<void> {
    try {
      console.error('🔍 벡터 DB 연결 테스트 중...');
      
      const command = `python search_vectordb.py "test" 1`;
      const { stdout, stderr } = await execAsync(command, {
        encoding: 'utf8',
        timeout: 20000, // 20초 타임아웃
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8'
        }
      });
      
      // stderr 체크 (Python 오류 감지)
      if (stderr && (stderr.includes('Error') || stderr.includes('Traceback'))) {
        throw new Error(`Python 스크립트 오류: ${stderr}`);
      }
      
      // stdout 체크
      if (!stdout.trim()) {
        throw new Error('Python 스크립트에서 빈 결과 반환');
      }
      
      // JSON 파싱 테스트
      let result;
      try {
        result = JSON.parse(stdout.trim());
      } catch (parseError) {
        throw new Error(`JSON 파싱 실패: ${parseError}\n출력: ${stdout}`);
      }
      
      // 결과 검증
      if (result.success !== true) {
        throw new Error(`벡터 DB 검색 실패: ${result.error || '알 수 없는 오류'}`);
      }
      
      console.error('✅ 벡터 DB 연결 테스트 성공');
      
    } catch (error) {
      throw new Error(`벡터 DB 검증 실패: ${error}`);
    }
  }

  async searchRelevantContent(query: string, nResults: number = 3): Promise<string[]> {
    if (!this.isInitialized) {
      throw new Error('RAG 시스템이 초기화되지 않았습니다');
    }

    try {
      console.error(`🔍 검색 실행: "${query}" (${nResults}개 결과 요청)`);
      
      const command = `python search_vectordb.py "${query.replace(/"/g, '\\"')}" ${nResults}`;
      const { stdout, stderr } = await execAsync(command, {
        encoding: 'utf8',
        timeout: 30000, // 30초 타임아웃
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8'
        }
      });
      
      // 오류 체크
      if (stderr && (stderr.includes('Error') || stderr.includes('Traceback'))) {
        console.error('⚠️ Python 스크립트 경고/오류:', stderr);
        return [`검색 중 오류가 발생했습니다: ${stderr}`];
      }
      
      if (!stdout.trim()) {
        console.error('⚠️ 빈 검색 결과');
        return ['검색 결과가 없습니다.'];
      }
      
      // JSON 파싱
      let result;
      try {
        result = JSON.parse(stdout.trim());
      } catch (parseError) {
        console.error('❌ JSON 파싱 오류:', parseError);
        console.error('원본 출력:', stdout.substring(0, 500));
        return ['검색 결과 파싱 중 오류가 발생했습니다.'];
      }
      
      // 결과 처리
      if (result.success && result.results && result.results.length > 0) {
        console.error(`✅ ${result.count}개 검색 결과 반환`);
        return result.results;
      } else if (result.success) {
        console.error('ℹ️ 검색은 성공했으나 결과가 없음');
        return ['검색 결과가 없습니다.'];
      } else {
        console.error('❌ 검색 실패:', result.error || '알 수 없는 오류');
        return [`검색 중 오류가 발생했습니다: ${result.error || '알 수 없는 오류'}`];
      }
      
    } catch (error) {
      console.error('💥 검색 실행 실패:', error);
      return [`검색 중 오류가 발생했습니다: ${error}`];
    }
  }

  isReady(): boolean {
    return this.isInitialized;
  }
}