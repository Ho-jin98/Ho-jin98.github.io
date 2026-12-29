import { projects } from './portfolio';

interface Entry {
  slug: string;
  title: string;
}

interface Overview {
  duration: string;
  summary: string;
  roles: string[];
  entries: Entry[];
}

const overviews: Record<string, Overview> = {
  hankkipot: {
    duration: '6주',
    summary: '대학생 식사 매칭에서 약속 참석 여부를 확인하는 기능을 구현했습니다. 기존에는 노쇼를 즉시 확정했지만, 노쇼 예정 상태를 도입해 책임비 정산 전에 이의를 제기할 수 있도록 변경했습니다.',
    roles: ['그룹 만남 인증과 위치 정보 관리', '노쇼 판정 및 이의제기 처리', '관리자 처리 정책 및 API', '서비스 구조 개선'],
    entries: [
      { slug: 'gps-qr-verification', title: '그룹 매칭의 GPS / QR 인증 및 완료 상태 관리' },
      { slug: 'no-show-settlement', title: '노쇼 판정과 책임비 정산 시점 분리' },
      { slug: 'admin-post-recovery', title: '관리자 게시글 강제 삭제 / 복원 및 책임비 처리' },
      { slug: 'meeting-extension', title: '그룹 매칭 시간 연장 요청 제어' },
      { slug: 'service-dependencies', title: '서비스 책임 분리 및 순환 의존 개선' },
      { slug: 'no-show-batch-queries', title: '노쇼 판정 배치의 반복 DB 조회 개선' },
      { slug: 'post-query-plan', title: '실행 계획 기반 게시글 목록 조회 성능 개선' },
      { slug: 'post-list-capacity', title: '게시글 목록 조회 API 부하 테스트 설계 및 처리 성능 검증' },
      { slug: 'gps-precision', title: 'GPS 좌표 저장 정밀도 문제 분석' },
    ],
  },
  'k-server': {
    duration: '10일',
    summary: '서비스 내부 포인트로 메뉴를 주문하는 개인 프로젝트입니다. 주문, 충전, 취소 시 사용자 행을 잠그고 포인트 잔액을 변경했습니다. 주문 이후 상태 변경과 인기 메뉴 집계를 비동기로 처리했습니다.',
    roles: ['전체 백엔드 설계 및 구현', '주문 및 포인트 관리', '이벤트 처리 및 인기 메뉴 집계'],
    entries: [
      { slug: 'point-concurrency', title: '주문 / 충전 / 취소 간 포인트 동시성 제어' },
      { slug: 'lock-commit-order', title: 'Facade 패턴을 활용한 책임 분리 및 분산락 처리 순서 개선' },
      { slug: 'point-history', title: '포인트 거래 이력 저장 시점 개선' },
      { slug: 'kafka-publication', title: 'Kafka 이벤트 발행 시점 및 실패 대응' },
      { slug: 'menu-ranking', title: '인기 메뉴 집계 오류 분석 및 해결' },
      { slug: 'order-integrity', title: '주문 항목 중복 저장 방지 및 거래 금액 보존' },
      { slug: 'jpa-auditing', title: 'JPA Auditing 설정에 따른 테스트 오류 해결' },
    ],
  },
  readys7: {
    duration: '3주',
    summary: '개발자와 의뢰자를 연결하는 용역 매칭 플랫폼입니다. 검색 비용과 캐싱이 집계 및 데이터 최신성에 미치는 영향을 고려했습니다.',
    roles: ['회원 / 클라이언트 / 관리자 API', '인증 / 인가', '통합 검색 및 인기 검색어', '검색 캐시 전략 설계 및 적용'],
    entries: [
      { slug: 'search-cache', title: 'QueryDSL 기반 통합 검색 및 Redis 캐시 전환' },
      { slug: 'search-ranking-separation', title: '검색 결과 캐시와 인기 검색어 집계 분리' },
      { slug: 'cache-invalidation', title: '데이터 변경에 따른 검색 캐시 무효화' },
      { slug: 'ranking-recovery', title: '인기 검색어 동시 갱신 및 랭킹 복구 방식 개선' },
      { slug: 'parallel-search', title: 'CompletableFuture 기반 통합 검색 병렬 조회' },
    ],
  },
  gyeonsaengbogam: {
    duration: '2주',
    summary: 'PortOne 외부 결제 API를 연동한 주문 및 결제 서비스입니다. AWS 기반 서비스 인프라 구축과 HTTPS 통신 환경 구성, 배포 자동화를 담당하고 실제 배포 환경에서 DB 연결 및 외부 결제 API 연동을 검증했습니다.',
    roles: ['팀장 | AWS 클라우드 인프라 구축', 'HTTPS 통신 환경 구성', 'GitHub Actions 기반 배포 자동화'],
    entries: [
      { slug: 'aws-infrastructure', title: 'AWS 기반 서비스 인프라 구축' },
      { slug: 'deployment-automation', title: 'GitHub Actions 기반 배포 자동화' },
    ],
  },
};

export const work = projects.map(project => {
  const { entries, ...overview } = overviews[project.slug];
  if (entries.length !== project.experienceCount) throw new Error(project.slug + ' 개발 경험 개수 불일치');
  const experiences = entries.map((entry, index) => ({
    ...entry,
    number: String(index + 1).padStart(2, '0'),
    href: `${project.href}/experiences/${entry.slug}`,
  }));
  return { ...project, ...overview, experiences };
});

export type Work = (typeof work)[number];
